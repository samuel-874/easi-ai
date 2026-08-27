import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import AppLogo from "@/components/ui/app-logo";
import PinInput from "@/components/ui/pin-input";
import { verifyPin } from "@/lib/pin";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  loadBiometricCredentials,
  saveBiometricCredentials,
  isBiometricLoginEnabled,
} from "@/lib/biometrics";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SettingsService } from "@/lib/services/settings-service";
import { BiometricIcon } from "@/components/ui/biometric-icon";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withRepeat,
  withDelay,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, signIn, signOut, refreshProfile, setUnlocked, isUnlocked, updatePin } = useAuth();
  const { colors, theme } = useTheme();
  const toast = useToast();

  // Sign In Form States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Biometrics States
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState("Biometrics");
  const [hasSavedBiometrics, setHasSavedBiometrics] = useState(false);
  const [showPinFallback, setShowPinFallback] = useState(false);

  // PIN Lock States
  const [pinValue, setPinValue] = useState("");
  const [pinError, setPinError] = useState(false);

  // Refs for form chaining
  const passwordRef = useRef<TextInput>(null);

  // Button animation
  const btnScale = useSharedValue(1);
  const btnAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.value }],
  }));

  const pressIn = () => {
    btnScale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };
  const pressOut = () => {
    btnScale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  useEffect(() => {
    async function checkBio() {
      const { supported, enrolled, type } = await checkBiometricSupport();
      setBiometricType(type);

      const isEnabled = await isBiometricLoginEnabled();
      const savedCreds = await loadBiometricCredentials();

      const settingsService = new SettingsService();
      const isPasswordFreeEnabled = await settingsService.isPasswordFreeLoginEnabled();
      const isAppBiometricsSetup = isEnabled || isPasswordFreeEnabled || !!profile?.biometric_enabled;

      setBiometricAvailable(supported && enrolled && isAppBiometricsSetup);
      setHasSavedBiometrics(supported && enrolled && isEnabled && !!savedCreds);
    }
    checkBio();
  }, [profile?.biometric_enabled]);

  // Automatically trigger biometric unlock on load if setup
  useEffect(() => {
    if (user && !isUnlocked && biometricAvailable && !showPinFallback) {
      handleBiometricSignIn();
    }
  }, [user, isUnlocked, biometricAvailable, showPinFallback]);

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      toast.warning("Input Required", "Please enter your email and password.");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsLoading(true);
    const { error } = await signIn(email.trim(), password.trim());
    setIsLoading(false);

    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error(
        "Sign In Failed",
        error.message || "Invalid login credentials",
      );
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const isEnabled = await isBiometricLoginEnabled();
      if (isEnabled) {
        await saveBiometricCredentials(email.trim(), password.trim());
      }
      toast.success("Welcome Back", "Logged in successfully.");
      await ensureVirtualAccount();
      await refreshProfile();
      setUnlocked(true);
      router.replace("/(app)/chat");
    }
  };

  const ensureVirtualAccount = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const currentUser = sessionData.session?.user;
    if (!currentUser) return;

    const { data: currentProfile } = await supabase
      .from("profiles")
      .select("account_number, first_name, last_name, phone")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (currentProfile?.account_number) return;

    await supabase.functions.invoke("create-virtual-account", {
      body: {
        email: currentUser.email,
        firstName: currentProfile?.first_name,
        lastName: currentProfile?.last_name,
        phone: currentProfile?.phone,
      },
      headers: sessionData.session?.access_token
        ? { Authorization: `Bearer ${sessionData.session.access_token}` }
        : undefined,
    });
  };

  const handleBiometricSignIn = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (user) {
      const authenticated = await authenticateWithBiometrics(
        `Log in with ${biometricType}`,
      );
      if (authenticated) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setUnlocked(true);
        toast.success("Authenticated", `Unlocked via ${biometricType}.`);
        router.replace("/(app)/chat");
      } else {
        setShowPinFallback(true);
      }
    } else {
      const savedCreds = await loadBiometricCredentials();
      if (!savedCreds) {
        toast.warning("Biometrics Not Set Up", "Please log in with password to configure biometrics.");
        return;
      }
      const authenticated = await authenticateWithBiometrics(
        `Log in with ${biometricType}`,
      );
      if (authenticated) {
        setIsLoading(true);
        const { error } = await signIn(savedCreds.email, savedCreds.password);
        setIsLoading(false);

        if (error) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          toast.error("Sign In Failed", error.message || "Could not log in with saved biometrics");
        } else {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          toast.success("Welcome Back", `Logged in via ${biometricType}.`);
          await ensureVirtualAccount();
          await refreshProfile();
          setUnlocked(true);
          router.replace("/(app)/chat");
        }
      }
    }
  };

  const handlePinComplete = async (enteredPin: string) => {
    const correctPin = profile?.pin_hash;
    if (correctPin) {
      if (verifyPin(enteredPin, correctPin)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setUnlocked(true);
        toast.success("Unlocked", "Identity verified.");
        router.replace("/(app)/chat");
      } else {
        setPinError(true);
        setPinValue("");
        setTimeout(() => setPinError(false), 600);
        toast.error("Incorrect PIN", "The PIN entered is invalid.");
      }
    } else {
      const { error } = await updatePin(enteredPin);
      if (error) {
        setPinError(true);
        setPinValue("");
        setTimeout(() => setPinError(false), 600);
        toast.error("PIN Setup Failed", error.message || "Could not save transaction PIN.");
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setUnlocked(true);
        toast.success("PIN Configured", "Your transaction PIN has been set.");
        router.replace("/(app)/chat");
      }
    }
  };

  const handleSignOutUser = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await signOut();
    toast.info("Logged Out", "Signed out successfully.");
  };

  // ─── IF SESSION EXISTS & LOCKED: RENDER PIN LOCK SCREEN ───────────────────────
  if (user && !isUnlocked) {
    const initials = profile ? `${profile.first_name?.[0] || 'E'}${profile.last_name?.[0] || 'A'}`.toUpperCase() : 'EA';

    // Biometric-first view (no PIN form, just biometric scan button)
    if (biometricAvailable && !showPinFallback) {
      return (
        <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
          <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView
              contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32, justifyContent: 'center' }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Brand Header */}
              <View style={styles.brandSection}>
                <AppLogo size={48} showText textStyle={[styles.brandName, { color: colors.textPrimary }]} />
              </View>

              {/* Lock Greeting */}
              <View style={styles.lockAvatarWrap}>
                <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                  <Text style={[styles.avatarText, { color: colors.accent }]}>{initials}</Text>
                </View>
                <Text style={[styles.lockTitle, { color: colors.textPrimary }]}>Welcome back, {profile?.first_name || 'User'}</Text>
                <Text style={[styles.lockSub, { color: colors.textSecondary }]}>
                  Unlock using {biometricType} to access your account.
                </Text>
              </View>

              {/* Centered Large Biometric Button */}
              <View style={styles.biometricCenterWrap}>
                <Pressable
                  style={({ pressed }) => [
                    styles.biometricLargeCircle,
                    {
                      backgroundColor: colors.primarySurface,
                      borderColor: colors.primary,
                      shadowColor: colors.primary,
                    },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                  ]}
                  onPress={handleBiometricSignIn}
                >
                  <BiometricIcon type={biometricType} size={54} color={colors.primary} />
                </Pressable>
                <Pressable onPress={handleBiometricSignIn} style={styles.biometricTapLabel}>
                  <Text style={[styles.biometricTapText, { color: colors.primary }]}>Tap to scan {biometricType}</Text>
                </Pressable>
              </View>

              {/* Action buttons */}
              <View style={styles.ctaSection}>
                <Pressable
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    { borderColor: colors.borderMedium },
                    pressed && { opacity: 0.7 },
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPinFallback(true);
                  }}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>Use PIN instead</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.signOutLink, pressed && { opacity: 0.6 }]}
                  onPress={handleSignOutUser}
                >
                  <Text style={[styles.signOutLinkText, { color: colors.primary }]}>Switch Account / Log Out</Text>
                </Pressable>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      );
    }

    // Standard PIN Lock View (Fallback)
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32, justifyContent: 'center' }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Header */}
            <View style={styles.brandSection}>
              <AppLogo size={48} showText textStyle={[styles.brandName, { color: colors.textPrimary }]} />
            </View>

            {/* Lock Greeting */}
            <View style={styles.lockAvatarWrap}>
              <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                <Text style={[styles.avatarText, { color: colors.accent }]}>{initials}</Text>
              </View>
              <Text style={[styles.lockTitle, { color: colors.textPrimary }]}>Welcome back, {profile?.first_name || 'User'}</Text>
              <Text style={[styles.lockSub, { color: colors.textSecondary }]}>Enter your 6-digit PIN to unlock application access.</Text>
            </View>

            {/* PIN Input */}
            <View style={styles.pinWrap}>
              <PinInput
                value={pinValue}
                onChange={setPinValue}
                onComplete={handlePinComplete}
                error={pinError}
                autoFocus
              />
            </View>

            {/* Action buttons */}
            <View style={styles.ctaSection}>
              {biometricAvailable && (
                <Pressable
                  style={({ pressed }) => [
                    styles.biometricBtn,
                    { borderColor: colors.primary, backgroundColor: colors.primarySurface },
                    pressed && { opacity: 0.8 },
                  ]}
                  onPress={handleBiometricSignIn}
                >
                  <BiometricIcon type={biometricType} size={20} color={colors.primary} />
                  <Text style={[styles.biometricText, { color: colors.primary }]}>Unlock with {biometricType}</Text>
                </Pressable>
              )}

              <Pressable
                style={({ pressed }) => [styles.signOutLink, pressed && { opacity: 0.6 }]}
                onPress={handleSignOutUser}
              >
                <Text style={[styles.signOutLinkText, { color: colors.primary }]}>Switch Account / Log Out</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ─── NORMAL SIGN IN FORM ──────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Brand mark */}
          <View style={styles.brandSection}>
            <AppLogo size={48} showText textStyle={[styles.brandName, { color: colors.textPrimary }]} />
          </View>

          {/* Hero headline */}
          <View style={styles.heroSection}>
            <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>Your money,{"\n"}your words.</Text>
            <Text style={[styles.heroSub, { color: colors.textSecondary }]}>
              Bank by chatting. No menus, no forms — just type.
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Email</Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: colors.bgInput, borderColor: colors.border },
                  emailFocused && { borderColor: colors.primary, backgroundColor: colors.primarySurface },
                ]}
              >
                <TextInput
                  style={[styles.input, { color: colors.textPrimary }]}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  textContentType="emailAddress"
                  autoComplete="email"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Password</Text>
                <Pressable
                  onPress={() =>
                    toast.info(
                      "Reset Password",
                      "Password reset instructions sent if email exists.",
                    )
                  }
                >
                  <Text style={[styles.forgotLink, { color: colors.primary }]}>Forgot?</Text>
                </Pressable>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: colors.bgInput, borderColor: colors.border },
                  passwordFocused && { borderColor: colors.primary, backgroundColor: colors.primarySurface },
                ]}
              >
                <TextInput
                  ref={passwordRef}
                  style={[styles.input, { flex: 1, color: colors.textPrimary }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  textContentType="password"
                  autoComplete="current-password"
                  returnKeyType="done"
                  onSubmitEditing={handleSignIn}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                />
                <Pressable
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={19}
                    color={colors.textMuted}
                  />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Sign in button */}
          <View style={styles.ctaSection}>
            <Animated.View style={btnAnimatedStyle}>
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
                onPress={handleSignIn}
                onPressIn={pressIn}
                onPressOut={pressOut}
                disabled={isLoading}
                android_ripple={{ color: colors.primaryLight }}
              >
                {isLoading ? (
                  <DotsLoader color="#fff" />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: colors.white }]}>Log in</Text>
                )}
              </Pressable>
            </Animated.View>

            {hasSavedBiometrics && (
              <Pressable
                style={({ pressed }) => [
                  styles.biometricBtn,
                  { borderColor: colors.primary, backgroundColor: colors.primarySurface },
                  pressed && { opacity: 0.8 },
                ]}
                onPress={handleBiometricSignIn}
                disabled={isLoading}
              >
                <BiometricIcon type={biometricType} size={22} color={colors.primary} />
                <Text style={[styles.biometricText, { color: colors.primary }]}>Log in with {biometricType}</Text>
              </Pressable>
            )}
          </View>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.textMuted }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {/* Sign up */}
          <Pressable
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderColor: colors.primary },
              pressed && { opacity: 0.7 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/(auth)/signup");
            }}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>Create an account</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function DotsLoader({ color }: { color: string }) {
  const dot1Y = useSharedValue(0);
  const dot2Y = useSharedValue(0);
  const dot3Y = useSharedValue(0);

  useEffect(() => {
    const bounce = (sv: typeof dot1Y, delay: number) => {
      sv.value = withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(-5, { duration: 220 }),
            withTiming(0, { duration: 220 }),
            withTiming(0, { duration: 500 }),
          ),
          -1,
        ),
      );
    };
    bounce(dot1Y, 0);
    bounce(dot2Y, 130);
    bounce(dot3Y, 260);
  }, []);

  const dot1Style = useAnimatedStyle(() => ({ transform: [{ translateY: dot1Y.value }] }));
  const dot2Style = useAnimatedStyle(() => ({ transform: [{ translateY: dot2Y.value }] }));
  const dot3Style = useAnimatedStyle(() => ({ transform: [{ translateY: dot3Y.value }] }));

  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "center", height: 20 }}>
      {[dot1Style, dot2Style, dot3Style].map((style, i) => (
        <Animated.View
          key={i}
          style={[
            { width: 7, height: 7, borderRadius: 4, backgroundColor: color },
            style,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 20,
  },

  // Brand
  brandSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 36,
  },
  brandName: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
  },

  // Hero
  heroSection: {
    marginBottom: 44,
  },
  heroTitle: {
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1.5,
    lineHeight: 46,
    marginBottom: 12,
  },
  heroSub: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400",
  },

  // Form
  form: { gap: 20, marginBottom: 28 },
  fieldGroup: { gap: 8 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: "600",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    height: 54,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  eyeBtn: { padding: 4 },

  // CTA
  ctaSection: { gap: 14, marginBottom: 32 },
  primaryBtn: {
    height: 58,
    borderRadius: 100,
    justifyContent: "center",
    alignItems: "center",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  biometricBtn: {
    height: 54,
    borderRadius: 100,
    borderWidth: 1.5,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  biometricText: {
    fontSize: 15,
    fontWeight: "600",
  },

  // Divider
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 13, fontWeight: "500" },

  // Secondary
  secondaryBtn: {
    height: 58,
    borderRadius: 100,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryBtnText: {
    fontSize: 16,
    fontWeight: "700",
  },

  // Lock Screen Styles
  lockAvatarWrap: {
    alignItems: "center",
    marginBottom: 32,
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: "800",
  },
  lockTitle: {
    fontSize: 24,
    fontWeight: "800",
    marginBottom: 6,
    textAlign: "center",
  },
  lockSub: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  pinWrap: {
    marginBottom: 36,
    paddingHorizontal: 10,
  },
  biometricCenterWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 40,
    gap: 12,
  },
  biometricLargeCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  biometricTapLabel: {
    paddingVertical: 4,
  },
  biometricTapText: {
    fontSize: 15,
    fontWeight: "700",
  },
  signOutLink: {
    alignItems: "center",
    paddingVertical: 12,
  },
  signOutLinkText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
