import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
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
  setBiometricEnabledFlag,
} from '@/lib/biometrics';
import { SettingsService } from '@/lib/services/settings-service';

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
  const [isSettingUp, setIsSettingUp] = useState(false);

  const handleEnableBiometrics = async () => {
    if (!user) return;
    setIsSettingUp(true);

    try {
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

  const handleSkip = () => {
    onClose();
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {/* Top Icon Badge */}
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryMuted }]}>
            <BiometricIcon type={biometricType} size={38} color={colors.primary} />
          </View>

          {/* Title & Description */}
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
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={handleEnableBiometrics}
            disabled={isSettingUp}
            activeOpacity={0.8}
          >
            {isSettingUp ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>Enable {biometricType}</Text>
            )}
          </TouchableOpacity>

          {/* Skip Button */}
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={handleSkip}
            disabled={isSettingUp}
            activeOpacity={0.7}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>Maybe Later</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  bulletList: {
    width: '100%',
    gap: 10,
    marginBottom: 24,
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
    marginBottom: 8,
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
