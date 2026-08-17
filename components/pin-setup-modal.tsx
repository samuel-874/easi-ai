import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BiometricIcon } from '@/components/ui/biometric-icon';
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

  const [pinValue, setPinValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['55%'], []);

  const isPinMissing = Boolean(user && !authLoading && profile && !profile.pin_hash);

  // Auto-present when PIN is missing
  useEffect(() => {
    if (isPinMissing) {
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

  const handlePinComplete = async (finalPin: string) => {
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const { error } = await updatePin(finalPin);
    setIsSubmitting(false);

    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('PIN Setup Failed', error.message || 'Could not save your PIN.');
      setPinValue('');
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('PIN Created!', 'Your 6-digit transaction PIN has been saved.');
      sheetRef.current?.dismiss();
    }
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

        <Text style={[styles.title, { color: colors.textPrimary }]}>Create Transaction PIN</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          Set a secure 6-digit PIN to authorize bank transfers and sensitive account actions.
        </Text>

        <PinInput
          value={pinValue}
          onChange={setPinValue}
          onComplete={handlePinComplete}
          autoFocus
          editable={!isSubmitting}
        />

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
    gap: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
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
    marginBottom: 8,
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
    marginTop: 8,
  },
  footerText: {
    fontSize: 12,
  },
});
