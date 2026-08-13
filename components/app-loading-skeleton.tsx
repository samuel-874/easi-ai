import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';

export default function AppLoadingSkeleton() {
  const shimmerValue = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerValue, {
          toValue: 1.0,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerValue, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [shimmerValue]);

  const animatedStyle = {
    opacity: shimmerValue,
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header skeleton */}
      <View style={styles.headerRow}>
        <Animated.View style={[styles.avatar, animatedStyle]} />
        <Animated.View style={[styles.headerTitle, animatedStyle]} />
        <Animated.View style={[styles.headerIcon, animatedStyle]} />
      </View>
      
      {/* Balance card skeleton */}
      <View style={styles.balanceCard}>
        <Animated.View style={[styles.cardLabel, animatedStyle]} />
        <Animated.View style={[styles.cardBalance, animatedStyle]} />
        <Animated.View style={[styles.cardInfo, animatedStyle]} />
      </View>
      
      {/* Chat messages skeleton */}
      <View style={styles.chatArea}>
        <Animated.View style={[styles.chatBubbleAI, animatedStyle]} />
        <Animated.View style={[styles.chatBubbleUser, animatedStyle]} />
        <Animated.View style={[styles.chatBubbleAI2, animatedStyle]} />
      </View>
      
      {/* Composer skeleton */}
      <View style={styles.composerBar}>
        <Animated.View style={[styles.composerInput, animatedStyle]} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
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
    backgroundColor: Colors.primaryMuted,
  },
  headerTitle: {
    flex: 1,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primaryMuted,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primaryMuted,
  },
  balanceCard: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 24,
    borderRadius: 20,
    backgroundColor: Colors.bgSurface,
    gap: 12,
  },
  cardLabel: {
    height: 12,
    width: '40%',
    borderRadius: 6,
    backgroundColor: Colors.primaryMuted,
  },
  cardBalance: {
    height: 28,
    width: '60%',
    borderRadius: 10,
    backgroundColor: Colors.primaryMuted,
  },
  cardInfo: {
    height: 14,
    width: '80%',
    borderRadius: 7,
    backgroundColor: Colors.primaryMuted,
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
    backgroundColor: Colors.primaryMuted,
  },
  chatBubbleUser: {
    width: '45%',
    height: 40,
    borderRadius: 16,
    backgroundColor: Colors.primaryMuted,
    alignSelf: 'flex-end',
  },
  chatBubbleAI2: {
    width: '65%',
    height: 50,
    borderRadius: 16,
    backgroundColor: Colors.primaryMuted,
  },
  composerBar: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 12,
  },
  composerInput: {
    height: 48,
    borderRadius: 100,
    backgroundColor: Colors.primaryMuted,
  },
});
