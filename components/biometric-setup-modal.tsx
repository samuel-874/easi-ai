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
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { supabase } from '@/lib/supabase';
import {
  authenticateWithBiometrics,
  setBiometricEnabledFlag,
} from '@/lib/biometrics';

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
        // Save flag in SecureStore
        await setBiometricEnabledFlag(true);

        // Update profile in Supabase
        const { error } = await supabase
          .from('profiles')
          .update({ biometric_enabled: true })
          .eq('id', user.id);

        if (error) {
          console.error('Error updating biometric_enabled in profile:', error);
        }

        await refreshProfile();

        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}

        toast.success(
          `${biometricType} Enabled`,
          `You can now use ${biometricType} for instant transfer verification.`
        );
        onClose();
      } else {
        toast.info(
          'Setup Cancelled',
          `Could not enable ${biometricType} without identity verification.`
        );
      }
    } catch (err: any) {
      toast.error('Setup Error', err?.message || 'Failed to set up biometrics.');
    } finally {
      setIsSettingUp(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Accent Badge */}
          <View style={styles.accentBadge}>
            <Ionicons name="sparkles" size={14} color={Colors.primary} />
            <Text style={styles.accentBadgeText}>Quick Setup</Text>
          </View>

          {/* Icon Wrap */}
          <View style={styles.iconWrap}>
            <Ionicons
              name={biometricType === 'Face ID' ? 'scan-outline' : 'finger-print-outline'}
              size={36}
              color={Colors.primary}
            />
          </View>

          <Text style={styles.title}>Enable {biometricType}?</Text>
          <Text style={styles.subtitle}>
            Your transfer was successful! Set up {biometricType} now so you can authorize future transfers with a single scan.
          </Text>

          {/* Buttons */}
          <View style={styles.btnStack}>
            <TouchableOpacity
              style={styles.enableBtn}
              onPress={handleEnableBiometrics}
              disabled={isSettingUp}
              activeOpacity={0.85}
            >
              {isSettingUp ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
                  <Text style={styles.enableBtnText}>Enable {biometricType}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipBtn}
              onPress={onClose}
              disabled={isSettingUp}
              activeOpacity={0.7}
            >
              <Text style={styles.skipBtnText}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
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
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.bg,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 28,
    elevation: 14,
  },
  accentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 100,
    backgroundColor: Colors.primaryMuted,
    marginBottom: 16,
  },
  accentBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: Colors.primarySurface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  btnStack: {
    width: '100%',
    gap: 10,
  },
  enableBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 52,
    borderRadius: 100,
    backgroundColor: Colors.primary,
  },
  enableBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.white,
  },
  skipBtn: {
    width: '100%',
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textMuted,
  },
});
