import React, { useRef, useEffect } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme-context';

interface PinInputProps {
  value: string;
  onChange: (pin: string) => void;
  onComplete?: (pin: string) => void;
  length?: number;
  error?: boolean;
  autoFocus?: boolean;
  editable?: boolean;
}

export default function PinInput({
  value,
  onChange,
  onComplete,
  length = 6,
  error = false,
  autoFocus = false,
  editable = true,
}: PinInputProps) {
  const { colors } = useTheme();
  const inputRef = useRef<TextInput>(null);
  const shakeX = useSharedValue(0);
  const prevLengthRef = useRef(value.length);

  // Shake animation on error
  useEffect(() => {
    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      shakeX.value = withSequence(
        withTiming(-12, { duration: 50 }),
        withTiming(12, { duration: 50 }),
        withTiming(-8, { duration: 50 }),
        withTiming(8, { duration: 50 }),
        withTiming(-4, { duration: 50 }),
        withTiming(0, { duration: 50 }),
      );
    }
  }, [error]);

  // Haptic on digit entry
  useEffect(() => {
    if (value.length > prevLengthRef.current && value.length > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    prevLengthRef.current = value.length;
  }, [value]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const handleTextChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, length);
    onChange(cleaned);
    if (cleaned.length === length) {
      onComplete?.(cleaned);
    }
  };

  const focusInput = () => {
    inputRef.current?.focus();
  };

  return (
    <View>
      {/* Hidden TextInput */}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleTextChange}
        keyboardType="number-pad"
        maxLength={length}
        secureTextEntry
        autoFocus={autoFocus}
        editable={editable}
        style={styles.hiddenInput}
        caretHidden
        contextMenuHidden
      />

      {/* Visual Dots */}
      <Pressable onPress={focusInput}>
        <Animated.View style={[styles.dotsRow, animatedStyle]}>
          {Array.from({ length }, (_, i) => {
            const isFilled = value.length > i;
            const isActive = value.length === i;
            return (
              <View
                key={i}
                style={[
                  styles.dotContainer,
                  {
                    backgroundColor: isFilled
                      ? colors.primarySurface
                      : colors.bgInput,
                    borderColor: error
                      ? colors.accentRed
                      : isFilled
                        ? colors.primary
                        : isActive
                          ? colors.primary
                          : colors.border,
                  },
                ]}
              >
                {isFilled && (
                  <View
                    style={[styles.filledDot, { backgroundColor: colors.primary }]}
                  />
                )}
              </View>
            );
          })}
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  dotContainer: {
    width: 48,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filledDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
