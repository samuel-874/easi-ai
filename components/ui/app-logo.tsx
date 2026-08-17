import React from "react";
import { Image, StyleSheet, Text, View, ViewStyle, TextStyle, StyleProp } from "react-native";
import { Colors } from "@/constants/colors";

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
      {showText && <Text style={[styles.brandText, textStyle]}>easi</Text>}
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
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
});

export default AppLogo;
