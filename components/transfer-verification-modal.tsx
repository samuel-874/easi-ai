import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import {
  checkBiometricSupport,
  authenticateWithBiometrics,
  isBiometricLoginEnabled,
} from '@/lib/biometrics';

interface TransferVerificationModalProps {
  visible: boolean;
  transferData: {
    recipientName?: string;
    amount?: number;
    bankName?: string;
    accountNumber?: string;
  } | null;
  onVerified: () => void;
  onCancel: () => void;
}

export default function TransferVerificationModal({
  visible,
  transferData,
  onVerified,
  onCancel,
}: TransferVerificationModalProps) {
  const { profile } = useAuth();
  const toast = useToast();

  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [isVerifying, setIsVerifying] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState('Face ID');
  const pinRefs = useRef<(TextInput | null)[]>([]);

  const amount = transferData?.amount ?? 0;
  const recipientName = transferData?.recipientName ?? 'Recipient';
  const bankName = transferData?.bankName ?? 'Bank';
  const accountNumber = transferData?.accountNumber ?? '';

  // Check biometric support & status when modal opens
  useEffect(() => {
    if (!visible) {
      setPin(['', '', '', '', '', '']);
      setIsVerifying(false);
      return;
    }

    async function initBiometrics() {
      const { supported, enrolled, type } = await checkBiometricSupport();
      setBiometricType(type);
      const isEnabled = await isBiometricLoginEnabled();
      const available = supported && enrolled && (profile?.biometric_enabled || isEnabled);
      setBiometricAvailable(available);

      // Auto-trigger biometric prompt if available
      if (available) {
        handleBiometricAuth(type);
      }
    }

    initBiometrics();
  }, [visible, profile?.biometric_enabled]);

  const handleBiometricAuth = async (typeLabel?: string) => {
    const label = typeLabel || biometricType;
    try {
      const success = await authenticateWithBiometrics(
        `Authorize transfer of ₦${amount.toLocaleString('en-NG')} to ${recipientName}`
      );
      if (success) {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        onVerified();
      }
    } catch (err) {
      console.log('Biometric authentication error:', err);
    }
  };

  const handlePinInput = (val: string, idx: number) => {
    const p = [...pin];
    p[idx] = val;
    setPin(p);

    if (val && idx < 5) {
      pinRefs.current[idx + 1]?.focus();
    }

    // Auto-submit when 6 digits entered
    const newPinStr = p.join('');
    if (newPinStr.length === 6) {
      verifyPin(newPinStr);
    }
  };

  const verifyPin = async (enteredPin: string) => {
    if (isVerifying) return;
    setIsVerifying(true);

    try {
      const correctPin = profile?.pin_hash;
      if (!correctPin || enteredPin === correctPin) {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
        setIsVerifying(false);
        onVerified();
      } else {
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch {}
        toast.error('Invalid PIN', 'The transaction PIN you entered is incorrect.');
        setPin(['', '', '', '', '', '']);
        pinRefs.current[0]?.focus();
        setIsVerifying(false);
      }
    } catch (err) {
      setIsVerifying(false);
      toast.error('Verification Error', 'Failed to verify PIN. Please try again.');
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.container}
        >
          <View style={styles.card}>
            {/* Close Button */}
            <TouchableOpacity style={styles.closeBtn} onPress={onCancel} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={Colors.textMuted} />
            </TouchableOpacity>

            {/* Icon Header */}
            <View style={styles.iconWrap}>
              <Ionicons name="lock-closed" size={28} color={Colors.primary} />
            </View>

            <Text style={styles.title}>Confirm Transfer</Text>

            {/* Transfer Summary Badge */}
            <View style={styles.summaryBox}>
              <Text style={styles.summaryAmount}>
                ₦{amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>
              <Text style={styles.summaryRecipient} numberOfLines={1}>
                to {recipientName}
              </Text>
              {bankName ? (
                <Text style={styles.summaryBank}>
                  {bankName} {accountNumber ? `• ${accountNumber}` : ''}
                </Text>
              ) : null}
            </View>

            <Text style={styles.subtitle}>
              Enter your 6-digit transaction PIN{biometricAvailable ? ` or use ${biometricType}` : ''} to authorize this payment.
            </Text>

            {/* PIN Inputs */}
            <View style={styles.pinRow}>
              {pin.map((digit, idx) => (
                <TextInput
                  key={idx}
                  ref={(r) => {
                    pinRefs.current[idx] = r;
                  }}
                  style={[styles.pinBox, digit ? styles.pinBoxFilled : null]}
                  value={digit}
                  onChangeText={(v) => handlePinInput(v, idx)}
                  keyboardType="number-pad"
                  maxLength={1}
                  secureTextEntry
                  selectTextOnFocus
                  autoFocus={idx === 0 && !biometricAvailable}
                />
              ))}
            </View>

            {/* Biometric Button if supported */}
            {biometricAvailable && (
              <TouchableOpacity
                style={styles.biometricBtn}
                onPress={() => handleBiometricAuth()}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={biometricType === 'Face ID' ? 'scan-outline' : 'finger-print-outline'}
                  size={22}
                  color={Colors.primary}
                />
                <Text style={styles.biometricBtnText}>Use {biometricType}</Text>
              </TouchableOpacity>
            )}

            {/* Verify Button */}
            <TouchableOpacity
              style={[styles.submitBtn, isVerifying && styles.disabledBtn]}
              onPress={() => verifyPin(pin.join(''))}
              disabled={isVerifying || pin.join('').length < 6}
              activeOpacity={0.8}
            >
              {isVerifying ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Authorize Transfer</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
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
  container: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: Colors.bg,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.bgSurface,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: Colors.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    marginTop: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 12,
    textAlign: 'center',
  },
  summaryBox: {
    width: '100%',
    backgroundColor: Colors.bgSurface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: -0.5,
  },
  summaryRecipient: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  summaryBank: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  pinRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  pinBox: {
    width: 44,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgInput,
    textAlign: 'center',
    fontSize: 20,
    color: Colors.textPrimary,
    fontWeight: '800',
  },
  pinBoxFilled: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  biometricBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 48,
    borderRadius: 100,
    backgroundColor: Colors.primaryMuted,
    marginBottom: 12,
  },
  biometricBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  submitBtn: {
    width: '100%',
    height: 52,
    borderRadius: 100,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.white,
  },
});
