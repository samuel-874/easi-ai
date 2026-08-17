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
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useToast } from '@/lib/toast-context';
import { supabase } from '@/lib/supabase';

export default function PinSetupModal() {
  const { user, profile, updatePin, refreshProfile, isLoading: authLoading } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();

  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProvisioningDva, setIsProvisioningDva] = useState(false);
  const [stableShow, setStableShow] = useState(false);
  const pinRefs = useRef<(TextInput | null)[]>([]);

  const isPinMissing = Boolean(user && !authLoading && profile && !profile.pin_hash);
  const isDvaMissing = Boolean(user && !authLoading && profile && !profile.account_number);

  useEffect(() => {
    if (isDvaMissing && user && !isProvisioningDva) {
      async function retryDva() {
        setIsProvisioningDva(true);
        try {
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
  }, [isDvaMissing, user, isProvisioningDva, profile?.first_name, profile?.last_name, profile?.phone, refreshProfile]);

  useEffect(() => {
    if (isPinMissing) {
      setStableShow(true);
    } else {
      setStableShow(false);
    }
  }, [isPinMissing]);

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
        savePin(newPin.join(''));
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
      savePin(fullPin);
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !pin[index] && index > 0) {
      pinRefs.current[index - 1]?.focus();
    }
  };

  const savePin = async (finalPin: string) => {
    setIsSubmitting(true);
    const { error } = await updatePin(finalPin);
    setIsSubmitting(false);

    if (error) {
      toast.error('PIN Setup Failed', error.message || 'Could not save your PIN.');
      setPin(['', '', '', '', '', '']);
      pinRefs.current[0]?.focus();
    } else {
      toast.success('PIN Created!', 'Your 6-digit transaction PIN has been saved.');
      setStableShow(false);
    }
  };

  if (!stableShow) return null;

  return (
    <Modal visible={stableShow} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
          <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            {/* Header Icon */}
            <View style={[styles.iconCircle, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
            </View>

            {/* Title & Description */}
            <Text style={[styles.title, { color: colors.textPrimary }]}>Create Transaction PIN</Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              Set a secure 6-digit PIN to authorize bank transfers and sensitive account actions.
            </Text>

            {/* 6-Digit PIN Inputs */}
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
                  editable={!isSubmitting}
                />
              ))}
            </View>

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
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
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
    alignItems: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  pinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    marginBottom: 16,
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
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  savingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  footerText: {
    fontSize: 12,
  },
});
