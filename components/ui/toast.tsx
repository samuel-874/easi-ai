import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/colors';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const { width } = Dimensions.get('window');

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  const insets = useSafeAreaInsets();

  if (toasts.length === 0) return null;

  return (
    <View
      style={[
        styles.container,
        { top: Math.max(insets.top + 6, 16) },
      ]}
      pointerEvents="box-none"
    >
      {toasts.map((toast) => (
        <SingleToast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </View>
  );
}

function SingleToast({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const translateY = useRef(new Animated.Value(-40)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -30,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.95,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss(toast.id);
    });
  };

  useEffect(() => {
    // Subtle haptic feedback when toast shows
    if (toast.type === 'error') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (toast.type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    // Entrance animation
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        speed: 20,
        bounciness: 6,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 20,
        bounciness: 5,
      }),
    ]).start();

    // Auto dismiss timer
    if (toast.duration && toast.duration > 0) {
      timerRef.current = setTimeout(() => {
        dismiss();
      }, toast.duration);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Icon & color styling based on type
  const getStatusConfig = () => {
    switch (toast.type) {
      case 'success':
        return {
          icon: 'checkmark' as const,
          bgColor: 'rgba(34, 197, 94, 0.20)', // Subtle translucent green
          borderColor: 'rgba(34, 197, 94, 0.35)',
          iconColor: '#4ADE80',
          badgeBg: Colors.primary,
        };
      case 'error':
        return {
          icon: 'close' as const,
          bgColor: 'rgba(239, 68, 68, 0.20)', // Subtle translucent red
          borderColor: 'rgba(239, 68, 68, 0.35)',
          iconColor: '#F87171',
          badgeBg: '#7F1D1D',
        };
      case 'warning':
        return {
          icon: 'warning-outline' as const,
          bgColor: 'rgba(245, 158, 11, 0.20)', // Subtle translucent amber
          borderColor: 'rgba(245, 158, 11, 0.35)',
          iconColor: '#FBBF24',
          badgeBg: '#78350F',
        };
      case 'info':
      default:
        return {
          icon: 'information-outline' as const,
          bgColor: 'rgba(59, 130, 246, 0.20)', // Subtle translucent blue
          borderColor: 'rgba(59, 130, 246, 0.35)',
          iconColor: '#60A5FA',
          badgeBg: Colors.primary,
        };
    }
  };

  const config = getStatusConfig();

  return (
    <Animated.View
      style={[
        styles.toastCard,
        {
          transform: [{ translateY }, { scale }],
          opacity,
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={dismiss}
        style={styles.toastContent}
      >
        {/* Left Badge Combo: Status icon circle + App Brand circle (matching image) */}
        <View style={styles.leftBadgeGroup}>
          <View style={[styles.statusCircle, { backgroundColor: config.bgColor, borderColor: config.borderColor }]}>
            <Ionicons name={config.icon} size={15} color={config.iconColor} />
          </View>

          <View style={[styles.brandCircle, { backgroundColor: config.badgeBg }]}>
            <Text style={styles.brandText}>e</Text>
          </View>
        </View>

        {/* Text Content */}
        <View style={styles.textWrap}>
          <Text style={styles.titleText} numberOfLines={1}>
            {toast.title}
          </Text>
          {toast.message ? (
            <Text style={styles.messageText} numberOfLines={2}>
              {toast.message}
            </Text>
          ) : null}
        </View>

        {/* Close Button */}
        <TouchableOpacity style={styles.closeBtn} onPress={dismiss} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="close" size={17} color="rgba(255, 255, 255, 0.45)" />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 99999,
    alignItems: 'center',
    gap: 8,
  },
  toastCard: {
    width: Math.min(width - 32, 420),
    backgroundColor: '#1E1E22', // Deep dark capsule background from screenshot
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 10,
    paddingHorizontal: 14,

    // Elevate shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leftBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: -8, // Slight overlap for pill look in design
  },
  statusCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    zIndex: 2,
  },
  brandCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
    borderWidth: 1.5,
    borderColor: '#1E1E22',
  },
  brandText: {
    color: Colors.accent,
    fontSize: 16,
    fontWeight: '800',
    marginTop: -2,
  },
  textWrap: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  messageText: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
