import React, { useEffect } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/lib/theme-context";
import AppLogo from "./ui/app-logo";

export function SplashScreenView() {
  const { colors, resolvedTheme } = useTheme();
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.92);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 400 });
    scale.value = withSpring(1, { damping: 8, stiffness: 40 });
  }, [opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar style={resolvedTheme === "dark" ? "light" : "dark"} />
      <Animated.View style={[styles.content, animatedStyle]}>
        <AppLogo size={88} />
        <Text style={[styles.brandTitle, { color: colors.textPrimary }]}>easi</Text>
        <Text style={[styles.tagline, { color: colors.textSecondary }]}>
          Your money, your words.
        </Text>

        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: "800",
    marginTop: 18,
    letterSpacing: -0.8,
  },
  tagline: {
    fontSize: 15,
    fontWeight: "500",
    marginTop: 6,
    textAlign: "center",
  },
  loadingWrap: {
    marginTop: 40,
    height: 32,
    justifyContent: "center",
    alignItems: "center",
  },
});

export default SplashScreenView;
