import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PinInput from '@/components/ui/pin-input';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useToast } from '@/lib/toast-context';
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PinSetupModal() {
  const { user, profile, updatePin, refreshProfile, isLoading: authLoading } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [pinStage, setPinStage] = useState<'create' | 'confirm'>('create');
  const [pinValue, setPinValue] = useState('');
  const [confirmPinValue, setConfirmPinValue] = useState('');
  const [pinError, setPinError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['58%'], []);

  const isPinMissing = Boolean(user && !authLoading && profile && !profile.pin_hash);

  // Auto-present when PIN is missing
  useEffect(() => {
    if (isPinMissing) {
      setPinStage('create');
      setPinValue('');
      setConfirmPinValue('');
      setPinError(false);
      sheetRef.current?.present();
    }
  }, [isPinMissing]);

  // Also handle DVA creation retry (same as original)
  const [isProvisioningDva, setIsProvisioningDva] = useState(false);
  const isDvaMissing = Boolean(user && !authLoading && profile && !profile.account_number);

  useEffect(() => {
    if (isDvaMissing && user && !isProvisioningDva) {
      async function retryDva() {
        setIsProvisioningDva(true);
        try {
          const { supabase } = require('@/lib/supabase');
          const { data: sessionData } = await supabase.auth.getSession();
          await supabase.functions.invoke('create-virtual-account', {
            body: {
              email: user!.email,
              firstName: profile?.first_name,
              lastName: profile?.last_name,
              phone: profile?.phone,
            },
            headers: sessionData.session?.access_token
              ? { Authorization: `Bearer ${sessionData.session.access_token}` }
              : undefined,
          });
          await refreshProfile();
        } catch (e) {
          console.warn('[EXPO LOG] DVA creation retry failed:', e);
        } finally {
          setIsProvisioningDva(false);
        }
      }
      retryDva();
    }
  }, [isDvaMissing, user, isProvisioningDva]);

  const handleCreateComplete = (enteredPin: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPinValue(enteredPin);
    setPinStage('confirm');
  };

  const handleConfirmComplete = async (enteredConfirmPin: string) => {
    if (enteredConfirmPin !== pinValue) {
      setPinError(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('PIN Mismatch', 'The confirmation PIN does not match. Please try again.');
      setConfirmPinValue('');
      setTimeout(() => setPinError(false), 600);
      return;
    }

    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const { error } = await updatePin(enteredConfirmPin);
    setIsSubmitting(false);

    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('PIN Setup Failed', error.message || 'Could not save your PIN.');
      setPinStage('create');
      setPinValue('');
      setConfirmPinValue('');
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('PIN Created!', 'Your 6-digit transaction PIN has been saved.');
      setPinStage('create');
      setPinValue('');
      setConfirmPinValue('');
      sheetRef.current?.dismiss();
    }
  };

  const handleBackToCreate = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPinStage('create');
    setConfirmPinValue('');
    setPinError(false);
  };

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} pressBehavior="none" />
    ),
    [],
  );

  if (!isPinMissing) return null;

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={snapPoints}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: colors.bgCard }}
      handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
      enablePanDownToClose={false}
    >
      <BottomSheetView style={[styles.content, { paddingBottom: insets.bottom + 20 }]}>
        {/* Header Icon */}
        <View style={[styles.iconCircle, { backgroundColor: colors.primaryMuted }]}>
          <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
        </View>

        {/* Step Badge */}
        <View style={[styles.stepBadge, { backgroundColor: colors.primaryMuted }]}>
          <Text style={[styles.stepBadgeText, { color: colors.primary }]}>
            {pinStage === 'create' ? 'Step 1 of 2' : 'Step 2 of 2'}
          </Text>
        </View>

        <Text style={[styles.title, { color: colors.textPrimary }]}>
          {pinStage === 'create' ? 'Create Transaction PIN' : 'Confirm Transaction PIN'}
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {pinStage === 'create'
            ? 'Set a secure 6-digit PIN to authorize bank transfers and sensitive account actions.'
            : 'Re-enter your 6-digit PIN to confirm.'}
        </Text>

        {pinStage === 'create' ? (
          <PinInput
            key="create-pin-input"
            value={pinValue}
            onChange={setPinValue}
            onComplete={handleCreateComplete}
            autoFocus
            editable={!isSubmitting}
          />
        ) : (
          <View style={styles.confirmWrap}>
            <PinInput
              key="confirm-pin-input"
              value={confirmPinValue}
              onChange={setConfirmPinValue}
              onComplete={handleConfirmComplete}
              error={pinError}
              autoFocus
              editable={!isSubmitting}
            />
            <Pressable
              onPress={handleBackToCreate}
              style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="arrow-back" size={14} color={colors.primary} />
              <Text style={[styles.backBtnText, { color: colors.primary }]}>Change original PIN</Text>
            </Pressable>
          </View>
        )}

        {isSubmitting && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.savingText, { color: colors.textSecondary }]}>Saving your PIN...</Text>
          </View>
        )}

        <View style={styles.footerNote}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
          <Text style={[styles.footerText, { color: colors.textMuted }]}>Never share your PIN with anyone</Text>
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  stepBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  confirmWrap: {
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  savingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  footerText: {
    fontSize: 12,
  },
});
