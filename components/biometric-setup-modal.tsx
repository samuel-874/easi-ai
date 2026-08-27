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
import type { PinInputRef } from '@/components/ui/pin-input';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useToast } from '@/lib/toast-context';
import { supabase } from '@/lib/supabase';
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  setBiometricEnabledFlag,
  saveTransferPin,
} from '@/lib/biometrics';
import { verifyPin } from '@/lib/pin';
import { SettingsService } from '@/lib/services/settings-service';
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface BiometricSetupModalProps {
  visible: boolean;
  biometricType?: string;
  onClose: () => void;
}

export default function BiometricSetupModal({
  visible,
  biometricType = 'Biometrics',
  onClose,
}: BiometricSetupModalProps) {
  const { user, profile, refreshProfile, updatePin } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [showPinStep, setShowPinStep] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState(false);
  const pinInputRef = useRef<PinInputRef | null>(null);

  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['65%'], []);

  useEffect(() => {
    if (visible) {
      setShowPinStep(false);
      setPinValue('');
      setPinError(false);
      setIsSettingUp(false);
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [visible]);

  // Focus PIN input when the PIN step is shown
  useEffect(() => {
    if (showPinStep) {
      const timer = setTimeout(() => {
        pinInputRef.current?.focus();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [showPinStep]);

  const handleStartPinEntry = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowPinStep(true);
  };

  const handlePinComplete = async (enteredPin: string) => {
    if (!user) return;
    setIsSettingUp(true);

    try {
      // Verify PIN against profile hash
      if (profile?.pin_hash) {
        if (!verifyPin(enteredPin, profile.pin_hash)) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setPinValue('');
          setPinError(true);
          setTimeout(() => setPinError(false), 600);
          toast.error('Incorrect PIN', 'The transaction PIN you entered is invalid.');
          setIsSettingUp(false);
          return;
        }
      } else {
        // User has no PIN yet — save it first
        const { error } = await updatePin(enteredPin);
        if (error) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setPinValue('');
          setPinError(true);
          setTimeout(() => setPinError(false), 600);
          toast.error('PIN Error', error.message || 'Could not save transaction PIN.');
          setIsSettingUp(false);
          return;
        }
        toast.success('PIN Saved', 'Your transaction PIN has been set.');
      }

      // PIN verified — now check biometric hardware & authenticate
      const { supported, enrolled } = await checkBiometricSupport();
      if (!supported || !enrolled) {
        toast.warning(
          'Biometrics Unavailable',
          `Please enroll ${biometricType} in your device Settings before enabling.`
        );
        setIsSettingUp(false);
        onClose();
        return;
      }

      const authenticated = await authenticateWithBiometrics(
        `Confirm your identity to enable ${biometricType}`
      );

      if (authenticated) {
        // Save PIN securely & enable biometrics
        await saveTransferPin(enteredPin);
        await setBiometricEnabledFlag(true);
        const settingsService = new SettingsService();
        await settingsService.setPasswordFreeLoginEnabled(true);

        const { error } = await supabase
          .from('profiles')
          .update({ biometric_enabled: true })
          .eq('id', user.id);

        if (error) {
          console.warn('[EXPO LOG] Could not update profile biometric flag in DB:', error.message);
        }

        await refreshProfile();
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast.success(
          `${biometricType} Enabled!`,
          `You can now quickly confirm transfers and log in using ${biometricType}.`
        );
        onClose();
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        toast.info('Cancelled', `Biometric setup was not completed.`);
      }
    } catch (err: any) {
      console.error('[EXPO LOG] Biometric setup error:', err);
      toast.error('Setup Error', err?.message || 'Could not setup biometrics.');
    } finally {
      setIsSettingUp(false);
    }
  };

  const handleDismiss = useCallback(() => {
    onClose();
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={snapPoints}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: colors.bgCard }}
      handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
      enablePanDownToClose
      onDismiss={handleDismiss}
    >
      <BottomSheetView style={[styles.content, { paddingBottom: insets.bottom + 20 }]}>
        {/* Top Icon Badge */}
        <View style={[styles.iconCircle, { backgroundColor: colors.primaryMuted }]}>
          <BiometricIcon type={biometricType} size={38} color={colors.primary} />
        </View>

        {!showPinStep ? (
          <>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Enable {biometricType}?</Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              Authorize transfers faster and secure your account using {biometricType} instead of typing your PIN every time.
            </Text>

            {/* Feature Bullets */}
            <View style={styles.bulletList}>
              <View style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accentGreen} />
                <Text style={[styles.bulletText, { color: colors.textPrimary }]}>Instant transfer authorization</Text>
              </View>
              <View style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accentGreen} />
                <Text style={[styles.bulletText, { color: colors.textPrimary }]}>Protected by hardware encryption</Text>
              </View>
              <View style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accentGreen} />
                <Text style={[styles.bulletText, { color: colors.textPrimary }]}>Fallback to PIN anytime</Text>
              </View>
            </View>

            {/* Enable Button */}
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={handleStartPinEntry}
              disabled={isSettingUp}
              android_ripple={{ color: colors.primaryLight }}
            >
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>Enable {biometricType}</Text>
            </Pressable>

            {/* Skip Button */}
            <Pressable
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.6 }]}
              onPress={onClose}
              disabled={isSettingUp}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>Maybe Later</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {profile?.pin_hash ? 'Enter Transaction PIN' : 'Create Transaction PIN'}
            </Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              {profile?.pin_hash
                ? `Enter your 6-digit PIN to securely link it with ${biometricType}.`
                : `Create a 6-digit transaction PIN. This will be used for transfers and linked with ${biometricType}.`}
            </Text>

            <PinInput
              value={pinValue}
              onChange={setPinValue}
              onComplete={handlePinComplete}
              error={pinError}
              autoFocus
              editable={!isSettingUp}
              inputRef={pinInputRef}
            />

            {isSettingUp && (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                  Verifying PIN...
                </Text>
              </View>
            )}

            <Pressable
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.6 }]}
              onPress={() => {
                setShowPinStep(false);
                setPinValue('');
                setPinError(false);
              }}
              disabled={isSettingUp}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>Back</Text>
            </Pressable>
          </>
        )}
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
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  bulletList: {
    width: '100%',
    gap: 10,
    marginBottom: 12,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bulletText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    borderRadius: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryBtn: {
    paddingVertical: 10,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
