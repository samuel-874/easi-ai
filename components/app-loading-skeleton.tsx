import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/lib/theme-context';

export default function AppLoadingSkeleton() {
  const { colors } = useTheme();
  const shimmer = useSharedValue(0.3);

  useEffect(() => {
    shimmer.value = withRepeat(
      withSequence(
        withTiming(1.0, { duration: 800 }),
        withTiming(0.3, { duration: 800 }),
      ),
      -1,
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: shimmer.value,
  }));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header skeleton */}
      <View style={styles.headerRow}>
        <Animated.View style={[styles.avatar, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.headerTitle, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.headerIcon, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
      </View>
      
      {/* Balance card skeleton */}
      <View style={[styles.balanceCard, { backgroundColor: colors.bgSurface }]}>
        <Animated.View style={[styles.cardLabel, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.cardBalance, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.cardInfo, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
      </View>
      
      {/* Chat messages skeleton */}
      <View style={styles.chatArea}>
        <Animated.View style={[styles.chatBubbleAI, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.chatBubbleUser, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.chatBubbleAI2, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
      </View>
      
      {/* Composer skeleton */}
      <View style={styles.composerBar}>
        <Animated.View style={[styles.composerInput, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
        <Animated.View style={[styles.composerVoiceBtn, { backgroundColor: colors.primaryMuted }, animatedStyle]} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  headerTitle: {
    flex: 1,
    height: 20,
    borderRadius: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  balanceCard: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 24,
    borderRadius: 20,
    gap: 12,
  },
  cardLabel: {
    height: 12,
    width: '40%',
    borderRadius: 6,
  },
  cardBalance: {
    height: 28,
    width: '60%',
    borderRadius: 10,
  },
  cardInfo: {
    height: 14,
    width: '80%',
    borderRadius: 7,
  },
  chatArea: {
    flex: 1,
    padding: 20,
    gap: 16,
  },
  chatBubbleAI: {
    width: '75%',
    height: 60,
    borderRadius: 16,
  },
  chatBubbleUser: {
    width: '45%',
    height: 40,
    borderRadius: 16,
    alignSelf: 'flex-end',
  },
  chatBubbleAI2: {
    width: '65%',
    height: 50,
    borderRadius: 16,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 12,
    gap: 8,
  },
  composerInput: {
    flex: 1,
    height: 48,
    borderRadius: 24,
  },
  composerVoiceBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
});
