import React from "react";
import { Image, StyleSheet, Text, View, ViewStyle, TextStyle, StyleProp } from "react-native";
import { useTheme } from "@/lib/theme-context";

interface AppLogoProps {
  size?: number;
  showText?: boolean;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}

export function AppLogo({
  size = 40,
  showText = false,
  textStyle,
  style,
}: AppLogoProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <Image
        source={require("@/assets/images/icon.png")}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
        }}
        resizeMode="contain"
      />
      {showText && <Text style={[styles.brandText, { color: colors.textPrimary }, textStyle]}>easi</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandText: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
});

export default AppLogo;
