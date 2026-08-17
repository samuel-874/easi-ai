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
import { BiometricIcon } from '@/components/ui/biometric-icon';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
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
  const { colors } = useTheme();
  const toast = useToast();

  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [isVerifying, setIsVerifying] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState('Face ID');
  const [showPinFallback, setShowPinFallback] = useState(false);
  const pinRefs = useRef<(TextInput | null)[]>([]);

  const amount = transferData?.amount ?? 0;
  const recipientName = transferData?.recipientName ?? 'Recipient';
  const bankName = transferData?.bankName ?? 'Bank';
  const accountNumber = transferData?.accountNumber ?? '';

  useEffect(() => {
    if (!visible) {
      setPin(['', '', '', '', '', '']);
      setIsVerifying(false);
      setShowPinFallback(false);
      return;
    }

    async function checkAndPromptBiometrics() {
      const { supported, enrolled, type } = await checkBiometricSupport();
      const enabled = await isBiometricLoginEnabled();
      const isBioActive = supported && enrolled && (enabled || !!profile?.biometric_enabled);
      setBiometricType(type);
      setBiometricAvailable(isBioActive);

      if (isBioActive) {
        // Automatically prompt native biometric authentication instead of waiting for PIN
        const success = await authenticateWithBiometrics(
          `Authorize transfer of ₦${amount.toLocaleString('en-NG')}`
        );
        if (success) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onVerified();
        } else {
          setShowPinFallback(true);
        }
      }
    }
    checkAndPromptBiometrics();
  }, [visible, amount, profile?.biometric_enabled]);

  const handleBiometricAuth = async () => {
    const success = await authenticateWithBiometrics(
      `Authorize transfer of ₦${amount.toLocaleString('en-NG')}`
    );
    if (success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onVerified();
    } else {
      setShowPinFallback(true);
    }
  };

  const handlePinChange = (text: string, index: number) => {
    const cleanText = text.replace(/[^0-9]/g, '');
    const newPin = [...pin];

    if (cleanText.length > 1) {
      const digits = cleanText.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) {
        newPin[i] = digits[i] || '';
      }
      setPin(newPin);
      if (digits.length === 6) {
        verifyPin(newPin.join(''));
      } else {
        pinRefs.current[Math.min(digits.length, 5)]?.focus();
      }
      return;
    }

    newPin[index] = cleanText;
    setPin(newPin);

    if (cleanText && index < 5) {
      pinRefs.current[index + 1]?.focus();
    }

    const fullPin = newPin.join('');
    if (fullPin.length === 6) {
      verifyPin(fullPin);
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !pin[index] && index > 0) {
      pinRefs.current[index - 1]?.focus();
    }
  };

  const verifyPin = async (enteredPin: string) => {
    setIsVerifying(true);

    if (profile?.pin_hash && enteredPin === profile.pin_hash) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsVerifying(false);
      onVerified();
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setIsVerifying(false);
      setPin(['', '', '', '', '', '']);
      pinRefs.current[0]?.focus();
      toast.error('Incorrect PIN', 'The transaction PIN you entered is invalid. Please try again.');
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
          <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Verify Transfer</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={onCancel}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Transfer Summary Card */}
            <View style={[styles.summaryBox, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>SENDING</Text>
              <Text style={[styles.amountText, { color: colors.primary }]}>
                ₦{amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.recipientRow}>
                <View style={styles.recipientInfo}>
                  <Text style={[styles.recipientName, { color: colors.textPrimary }]}>{recipientName}</Text>
                  <Text style={[styles.recipientMeta, { color: colors.textSecondary }]}>
                    {bankName} • {accountNumber}
                  </Text>
                </View>
              </View>
            </View>

            {biometricAvailable && !showPinFallback ? (
              <View style={styles.biometricArea}>
                <TouchableOpacity
                  style={[styles.biometricLargeBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
                  onPress={handleBiometricAuth}
                  activeOpacity={0.85}
                >
                  <BiometricIcon type={biometricType} size={42} color={colors.white} />
                </TouchableOpacity>
                <Text style={[styles.biometricLabel, { color: colors.textPrimary }]}>
                  Authorize with {biometricType}
                </Text>
                <TouchableOpacity onPress={() => setShowPinFallback(true)} style={styles.usePinLink}>
                  <Text style={[styles.usePinText, { color: colors.primary }]}>Use Transaction PIN instead</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* PIN Instructions */}
                <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                  Enter your 6-digit Transaction PIN to authorize
                </Text>

                {/* 6-Digit PIN Input Boxes */}
                <View style={styles.pinRow}>
                  {pin.map((digit, index) => (
                    <TextInput
                      key={index}
                      ref={(el) => {
                        pinRefs.current[index] = el;
                      }}
                      style={[
                        styles.pinBox,
                        { backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.textPrimary },
                        digit ? { borderColor: colors.primary, backgroundColor: colors.primarySurface } : null,
                      ]}
                      value={digit}
                      onChangeText={(text) => handlePinChange(text, index)}
                      onKeyPress={(e) => handleKeyPress(e, index)}
                      keyboardType="number-pad"
                      maxLength={6}
                      secureTextEntry
                      selectTextOnFocus
                      editable={!isVerifying}
                    />
                  ))}
                </View>

                {biometricAvailable && (
                  <TouchableOpacity onPress={handleBiometricAuth} style={styles.usePinLink}>
                    <Text style={[styles.usePinText, { color: colors.primary, textAlign: 'center' }]}>
                      Scan {biometricType} again
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {isVerifying ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.verifyingText, { color: colors.textSecondary }]}>Authorizing transfer...</Text>
              </View>
            ) : null}

            {/* Cancel Button */}
            <TouchableOpacity style={styles.cancelLink} onPress={onCancel} activeOpacity={0.6}>
              <Text style={[styles.cancelLinkText, { color: colors.textMuted }]}>Cancel Transfer</Text>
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
    maxWidth: 420,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  summaryBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  amountText: {
    fontSize: 26,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recipientInfo: {
    flex: 1,
  },
  recipientName: {
    fontSize: 15,
    fontWeight: '700',
  },
  recipientMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  instructionText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  pinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 8,
  },
  pinBox: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  verifyingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  biometricBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 100,
    marginTop: 4,
  },
  biometricBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  biometricArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 12,
  },
  biometricLargeBtn: {
    width: 90,
    height: 90,
    borderRadius: 45,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  biometricLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  usePinLink: {
    marginTop: 8,
    paddingVertical: 6,
  },
  usePinText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
