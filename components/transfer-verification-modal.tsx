import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BiometricIcon } from '@/components/ui/biometric-icon';
import PinInput from '@/components/ui/pin-input';
import type { PinInputRef } from '@/components/ui/pin-input';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useToast } from '@/lib/toast-context';
import {
  checkBiometricSupport,
  authenticateWithBiometrics,
  isBiometricLoginEnabled,
  loadTransferPin,
  clearTransferPin,
  setBiometricEnabledFlag,
} from '@/lib/biometrics';
import { supabase } from '@/lib/supabase';
import { SettingsService } from '@/lib/services/settings-service';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { calculateTransferFeeBreakdown } from '@/lib/fee';
import { verifyPin } from '@/lib/pin';

interface TransferVerificationModalProps {
  visible: boolean;
  transferData: {
    recipientName?: string;
    amount?: number;
    bankName?: string;
    accountNumber?: string;
  } | null;
  onVerified: (pin?: string) => void;
  onCancel: () => void;
}

export default function TransferVerificationModal({
  visible,
  transferData,
  onVerified,
  onCancel,
}: TransferVerificationModalProps) {
  const { user, profile, updatePin } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();

  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometrics');
  const [showPinFallback, setShowPinFallback] = useState(false);
  const pinInputRef = useRef<PinInputRef | null>(null);

  const amount = transferData?.amount ?? 0;
  const recipientName = transferData?.recipientName ?? 'Recipient';
  const bankName = transferData?.bankName ?? 'Bank';
  const accountNumber = transferData?.accountNumber ?? '';
  const { transferFee, stampDuty, totalFee: fee } = calculateTransferFeeBreakdown(amount);
  const total = amount + fee;

  const userBalance = profile?.balance ?? 0;
  const isInsufficient = amount > 0 && userBalance < total;
  const shortfall = Math.max(0, total - userBalance);

  // Trigger biometric or PIN flow whenever modal becomes visible
  useEffect(() => {
    if (visible) {
      setPinValue('');
      setPinError(false);
      setIsVerifying(false);

      if (isInsufficient) {
        setShowPinFallback(true);
        return;
      }

      (async () => {
        try {
          console.log('[EXPO LOG][VERIFY] Checking biometric support on verify modal open...');
          const { supported, enrolled, type } = await checkBiometricSupport();
          const enabled = await isBiometricLoginEnabled();
          const isBioActive = supported && enrolled && (enabled || !!profile?.biometric_enabled);

          setBiometricType(type);
          setBiometricAvailable(isBioActive);

          if (isBioActive) {
            setShowPinFallback(false);
            const success = await authenticateWithBiometrics(
              `Authorize transfer of ₦${amount.toLocaleString('en-NG')}`
            );
            if (success) {
              // Face ID passed — retrieve the securely stored PIN
              const storedPin = await loadTransferPin();
              if (storedPin) {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onVerified(storedPin);
              } else {
                // PIN missing from SecureStore — disable biometrics & fallback to PIN keypad
                console.warn('[EXPO LOG][VERIFY] Biometric passed but no stored PIN found. Disabling biometrics.');
                await setBiometricEnabledFlag(false);
                await clearTransferPin();
                const settingsService = new SettingsService();
                await settingsService.setPasswordFreeLoginEnabled(false);
                if (user?.id) {
                  await supabase.from('profiles').update({ biometric_enabled: false }).eq('id', user.id);
                }
                setBiometricAvailable(false);
                setShowPinFallback(true);
                toast.warning(
                  `${type} Disabled`,
                  `Your stored PIN was not found. Please enter your PIN and re-enable ${type} in Settings.`
                );
              }
            } else {
              // Biometric cancelled or failed -> fallback directly to PIN
              setShowPinFallback(true);
            }
          } else {
            // Hardware not supported or unenrolled natively -> go directly to PIN
            setShowPinFallback(true);
          }
        } catch (err) {
          console.error('[EXPO LOG][VERIFY] Error in biometric verification flow:', err);
          setShowPinFallback(true);
        }
      })();
    }
  }, [visible, amount, isInsufficient, profile?.biometric_enabled]);

  // Explicitly focus the PIN input when fallback is shown, since autoFocus alone
  // doesn't reliably trigger the keyboard after a biometric flow or view swap.
  useEffect(() => {
    if (visible && showPinFallback && !isInsufficient) {
      const timer = setTimeout(() => {
        pinInputRef.current?.focus();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [visible, showPinFallback, isInsufficient]);

  const handleBiometricAuth = async () => {
    if (isInsufficient) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('Insufficient Balance', `Available: ₦${userBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}, Required: ₦${total.toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const success = await authenticateWithBiometrics(
      `Authorize transfer of ₦${amount.toLocaleString('en-NG')}`
    );
    if (success) {
      const storedPin = await loadTransferPin();
      if (storedPin) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onVerified(storedPin);
      } else {
        // PIN missing — disable biometrics & fallback
        console.warn('[EXPO LOG][VERIFY] Biometric passed but no stored PIN. Disabling biometrics.');
        await setBiometricEnabledFlag(false);
        await clearTransferPin();
        const settingsService = new SettingsService();
        await settingsService.setPasswordFreeLoginEnabled(false);
        if (user?.id) {
          await supabase.from('profiles').update({ biometric_enabled: false }).eq('id', user.id);
        }
        setBiometricAvailable(false);
        setShowPinFallback(true);
        toast.warning(
          `${biometricType} Disabled`,
          `Your stored PIN was not found. Please enter your PIN and re-enable ${biometricType} in Settings.`
        );
      }
    } else {
      setShowPinFallback(true);
    }
  };

  const handlePinComplete = async (enteredPin: string) => {
    if (isInsufficient) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('Insufficient Balance', `Available: ₦${userBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}, Required: ₦${total.toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`);
      setPinValue('');
      return;
    }
    setIsVerifying(true);
    if (profile?.pin_hash) {
      if (verifyPin(enteredPin, profile.pin_hash)) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setIsVerifying(false);
        onVerified(enteredPin);
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setIsVerifying(false);
        setPinValue('');
        setPinError(true);
        setTimeout(() => setPinError(false), 600);
        toast.error('Incorrect PIN', 'The transaction PIN you entered is invalid. Please try again.');
      }
    } else {
      // User does not have a PIN saved in profile — save it and verify
      const { error } = await updatePin(enteredPin);
      setIsVerifying(false);
      if (error) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPinValue('');
        setPinError(true);
        setTimeout(() => setPinError(false), 600);
        toast.error('PIN Error', error.message || 'Could not verify transaction PIN.');
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast.success('PIN Saved', 'Your transaction PIN has been set and verified.');
        onVerified(enteredPin);
      }
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        {/* Backdrop Pressable to dismiss modal */}
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={onCancel}
          accessible={false}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.sheetContainer,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
          >
            {/* Drag Indicator */}
            <View style={styles.indicatorWrap}>
              <View style={[styles.indicator, { backgroundColor: colors.border }]} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Verify Transfer</Text>
              <Pressable
                style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
                onPress={onCancel}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            {/* Transfer Summary Card */}
            <View
              style={[
                styles.summaryBox,
                { backgroundColor: colors.bgInput, borderColor: colors.border },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <View>
                  <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>SENDING</Text>
                  <Text style={[styles.amountText, { color: colors.primary }]}>
                    ₦{amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </Text>
                </View>
                {fee > 0 && (
                  <View style={[styles.summaryFeeBadge, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
                    <Text style={[styles.summaryFeeText, { color: colors.textSecondary }]}>
                      Fee: ₦{fee.toFixed(2)}
                    </Text>
                  </View>
                )}
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.recipientRow}>
                <View style={styles.recipientInfo}>
                  <Text style={[styles.recipientName, { color: colors.textPrimary }]}>
                    {recipientName}
                  </Text>
                  <Text style={[styles.recipientMeta, { color: colors.textSecondary }]}>
                    {bankName} • {accountNumber}
                  </Text>
                </View>
                {total > amount && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.summarySubLabel, { color: colors.textMuted }]}>TOTAL</Text>
                    <Text style={[styles.totalText, { color: colors.textPrimary }]}>
                      ₦{total.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Biometric vs PIN vs Insufficient Balance Content */}
            {isInsufficient ? (
              <View style={styles.insufficientBox}>
                <View style={styles.insufficientHeader}>
                  <Ionicons name="alert-circle" size={22} color="#EF4444" />
                  <Text style={styles.insufficientTitle}>Insufficient Balance</Text>
                </View>
                <Text style={[styles.insufficientDesc, { color: colors.textSecondary }]}>
                  Your available balance is ₦{userBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}, which is not enough to complete this transfer (including the ₦{fee} fee).
                </Text>
                <View style={[styles.shortfallRow, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
                  <Text style={[styles.shortfallLabel, { color: colors.textMuted }]}>Shortfall Needed</Text>
                  <Text style={styles.shortfallAmount}>
                    ₦{shortfall.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </Text>
                </View>
              </View>
            ) : biometricAvailable && !showPinFallback ? (
              <View style={styles.biometricArea}>
                <Pressable
                  style={({ pressed }) => [
                    styles.biometricLargeBtn,
                    { backgroundColor: colors.primary, shadowColor: colors.primary },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                  ]}
                  onPress={handleBiometricAuth}
                >
                  <BiometricIcon type={biometricType} size={42} color={colors.white} />
                </Pressable>
                <Text style={[styles.biometricLabel, { color: colors.textPrimary }]}>
                  Authorize with {biometricType}
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPinFallback(true);
                  }}
                  style={styles.usePinLink}
                >
                  <Text style={[styles.usePinText, { color: colors.primary }]}>
                    Use Transaction PIN instead
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.pinArea}>
                <Text style={[styles.instructionText, { color: colors.textSecondary }]}>
                  {profile?.pin_hash
                    ? 'Enter your 6-digit Transaction PIN to authorize'
                    : 'Create a 6-digit Transaction PIN to authorize'}
                </Text>

                <PinInput
                  value={pinValue}
                  onChange={setPinValue}
                  onComplete={handlePinComplete}
                  error={pinError}
                  autoFocus
                  editable={!isVerifying}
                  inputRef={pinInputRef}
                />

                {biometricAvailable && (
                  <Pressable
                    onPress={handleBiometricAuth}
                    style={({ pressed }) => [styles.usePinLink, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={[styles.usePinText, { color: colors.primary, textAlign: 'center' }]}>
                      Scan {biometricType} again
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Loading / Verifying Indicator */}
            {isVerifying && (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.verifyingText, { color: colors.textSecondary }]}>
                  Authorizing transfer...
                </Text>
              </View>
            )}

            {/* Cancel Button */}
            <Pressable
              style={({ pressed }) => [styles.cancelLink, pressed && { opacity: 0.6 }]}
              onPress={onCancel}
            >
              <Text style={[styles.cancelLinkText, { color: colors.textMuted }]}>
                Cancel Transfer
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  keyboardWrap: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 20,
  },
  indicatorWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  indicator: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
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
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryFeeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  summaryFeeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  summarySubLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  totalText: {
    fontSize: 14,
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
  biometricArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 12,
  },
  biometricLargeBtn: {
    width: 84,
    height: 84,
    borderRadius: 42,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  biometricLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  pinArea: {
    alignItems: 'center',
    gap: 16,
    paddingVertical: 8,
  },
  instructionText: {
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '500',
  },
  usePinLink: {
    paddingVertical: 6,
  },
  usePinText: {
    fontSize: 14,
    fontWeight: '700',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  verifyingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  insufficientBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    padding: 16,
    gap: 10,
    marginVertical: 6,
  },
  insufficientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  insufficientTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#EF4444',
  },
  insufficientDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  shortfallRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  shortfallLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  shortfallAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EF4444',
  },
});
