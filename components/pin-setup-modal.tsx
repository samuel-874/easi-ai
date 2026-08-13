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
import { Colors } from '@/constants/colors';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { supabase } from '@/lib/supabase';

export default function PinSetupModal() {
  const { user, profile, updatePin, refreshProfile, isLoading: authLoading } = useAuth();
  const toast = useToast();

  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProvisioningDva, setIsProvisioningDva] = useState(false);
  const [stableShow, setStableShow] = useState(false);
  const pinRefs = useRef<(TextInput | null)[]>([]);

  const isPinMissing = Boolean(user && !authLoading && profile && !profile.pin_hash);
  const isDvaMissing = Boolean(user && !authLoading && profile && !profile.account_number);

  // Auto-retry DVA creation if user is logged in but missing virtual account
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
        } catch (err) {
          console.log('Background DVA retry error:', err);
        } finally {
          setIsProvisioningDva(false);
        }
      }
      retryDva();
    }
  }, [isDvaMissing, user]);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    if (isPinMissing) {
      timeout = setTimeout(() => {
        setStableShow(true);
      }, 800);
    } else {
      setStableShow(false);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [isPinMissing]);

  if (!stableShow) return null;

  const handlePinInput = (val: string, idx: number) => {
    const p = [...pin];
    p[idx] = val;
    setPin(p);
    if (val && idx < 5) {
      pinRefs.current[idx + 1]?.focus();
    }
  };

  const handleSavePin = async () => {
    const pinStr = pin.join('');
    if (pinStr.length < 6) {
      toast.warning('PIN Incomplete', 'Please enter all 6 digits of your PIN.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await updatePin(pinStr);
    setIsSubmitting(false);

    if (error) {
      toast.error('Failed to Save PIN', error.message || 'Could not update your PIN.');
    } else {
      toast.success('PIN Set Successfully', 'Your 6-digit transaction PIN is now saved.');
      setPin(['', '', '', '', '', '']);
    }
  };

  return (
    <Modal
      visible={stableShow}
      animationType="slide"
      transparent
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.container}
        >
          <View style={styles.card}>
            {/* Icon header */}
            <View style={styles.iconWrap}>
              <Ionicons name="shield-checkmark" size={32} color={Colors.primary} />
            </View>

            <Text style={styles.title}>Set Transaction PIN</Text>
            <Text style={styles.subtitle}>
              A 6-digit PIN is required to authorize transfers and secure your banking transactions.
            </Text>

            {/* PIN Input Boxes */}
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
                />
              ))}
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSavePin}
              disabled={isSubmitting}
              activeOpacity={0.8}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Save PIN & Continue</Text>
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
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  pinRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 28,
  },
  pinBox: {
    width: 44,
    height: 54,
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
  submitBtn: {
    width: '100%',
    height: 54,
    borderRadius: 100,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.white,
  },
});
