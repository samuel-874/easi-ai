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
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useToast } from '@/lib/toast-context';
import { supabase } from '@/lib/supabase';
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  setBiometricEnabledFlag,
} from '@/lib/biometrics';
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
  biometricType = 'Face ID',
  onClose,
}: BiometricSetupModalProps) {
  const { user, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [isSettingUp, setIsSettingUp] = useState(false);

  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['55%'], []);

  useEffect(() => {
    if (visible) {
      sheetRef.current?.present();
    } else {
      sheetRef.current?.dismiss();
    }
  }, [visible]);

  const handleEnableBiometrics = async () => {
    if (!user) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsSettingUp(true);

    try {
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
          onPress={handleEnableBiometrics}
          disabled={isSettingUp}
          android_ripple={{ color: colors.primaryLight }}
        >
          {isSettingUp ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={[styles.primaryBtnText, { color: colors.white }]}>Enable {biometricType}</Text>
          )}
        </Pressable>

        {/* Skip Button */}
        <Pressable
          style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.6 }]}
          onPress={onClose}
          disabled={isSettingUp}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>Maybe Later</Text>
        </Pressable>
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
});
