import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import AppLogo from "@/components/ui/app-logo";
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
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, signIn, signOut, refreshProfile, setUnlocked, isUnlocked } = useAuth();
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

  // PIN Lock States (when user session exists but isUnlocked is false)
  const [pinDigits, setPinDigits] = useState(["", "", "", "", "", ""]);
  const [pinError, setPinError] = useState(false);
  const pinRefs = useRef<(TextInput | null)[]>([]);

  const btnScale = useRef(new Animated.Value(1)).current;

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

  const pressIn = () =>
    Animated.spring(btnScale, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 30,
    }).start();
  const pressOut = () =>
    Animated.spring(btnScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
    }).start();

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      toast.warning("Input Required", "Please enter your email and password.");
      return;
    }

    setIsLoading(true);
    const { error } = await signIn(email.trim(), password.trim());
    setIsLoading(false);

    if (error) {
      toast.error(
        "Sign In Failed",
        error.message || "Invalid login credentials",
      );
    } else {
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
    if (user) {
      // Session lock screen mode
      const authenticated = await authenticateWithBiometrics(
        `Log in with ${biometricType}`,
      );
      if (authenticated) {
        setUnlocked(true);
        toast.success("Authenticated", `Unlocked via ${biometricType}.`);
        router.replace("/(app)/chat");
      } else {
        setShowPinFallback(true);
      }
    } else {
      // Sign in form mode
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
          toast.error("Sign In Failed", error.message || "Could not log in with saved biometrics");
        } else {
          toast.success("Welcome Back", `Logged in via ${biometricType}.`);
          await ensureVirtualAccount();
          await refreshProfile();
          setUnlocked(true);
          router.replace("/(app)/chat");
        }
      }
    }
  };

  const handlePinDigitInput = (val: string, idx: number) => {
    setPinError(false);
    const newPin = [...pinDigits];
    newPin[idx] = val;
    setPinDigits(newPin);

    if (val && idx < 5) {
      pinRefs.current[idx + 1]?.focus();
    }

    const fullPin = newPin.join("");
    if (fullPin.length === 6) {
      verifyUnlockPin(fullPin);
    }
  };

  const verifyUnlockPin = (enteredPin: string) => {
    const correctPin = profile?.pin_hash;
    if (!correctPin || enteredPin === correctPin) {
      setUnlocked(true);
      toast.success("Unlocked", "Identity verified.");
      router.replace("/(app)/chat");
    } else {
      setPinError(true);
      toast.error("Incorrect PIN", "The PIN entered is invalid.");
      setPinDigits(["", "", "", "", "", ""]);
      pinRefs.current[0]?.focus();
    }
  };

  const handleSignOutUser = async () => {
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
                <TouchableOpacity
                  style={[
                    styles.biometricLargeCircle,
                    {
                      backgroundColor: colors.primarySurface,
                      borderColor: colors.primary,
                      shadowColor: colors.primary,
                    },
                  ]}
                  onPress={handleBiometricSignIn}
                  activeOpacity={0.85}
                >
                  <BiometricIcon type={biometricType} size={54} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={handleBiometricSignIn} style={styles.biometricTapLabel}>
                  <Text style={[styles.biometricTapText, { color: colors.primary }]}>Tap to scan {biometricType}</Text>
                </TouchableOpacity>
              </View>

              {/* Action buttons */}
              <View style={styles.ctaSection}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { borderColor: colors.borderMedium }]}
                  onPress={() => setShowPinFallback(true)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>Use PIN instead</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.signOutLink}
                  onPress={handleSignOutUser}
                >
                  <Text style={[styles.signOutLinkText, { color: colors.primary }]}>Switch Account / Log Out</Text>
                </TouchableOpacity>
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

            {/* PIN Inputs */}
            <View style={styles.pinRow}>
              {pinDigits.map((digit, idx) => (
                <TextInput
                  key={idx}
                  ref={(r) => {
                    pinRefs.current[idx] = r;
                  }}
                  style={[
                    styles.pinBox,
                    { backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.textPrimary },
                    digit ? { borderColor: colors.primary, backgroundColor: colors.primarySurface } : null,
                    pinError ? { borderColor: colors.accentRed } : null,
                  ]}
                  value={digit}
                  onChangeText={(v) => handlePinDigitInput(v, idx)}
                  keyboardType="number-pad"
                  maxLength={1}
                  secureTextEntry
                  selectTextOnFocus
                />
              ))}
            </View>

            {/* Action buttons */}
            <View style={styles.ctaSection}>
              {biometricAvailable && (
                <TouchableOpacity
                  style={[styles.biometricBtn, { borderColor: colors.primary, backgroundColor: colors.primarySurface }]}
                  onPress={handleBiometricSignIn}
                >
                  <BiometricIcon type={biometricType} size={20} color={colors.primary} />
                  <Text style={[styles.biometricText, { color: colors.primary }]}>Unlock with {biometricType}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.signOutLink}
                onPress={handleSignOutUser}
              >
                <Text style={[styles.signOutLinkText, { color: colors.primary }]}>Switch Account / Log Out</Text>
              </TouchableOpacity>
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
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>Password</Text>
                <TouchableOpacity
                  onPress={() =>
                    toast.info(
                      "Reset Password",
                      "Password reset instructions sent if email exists.",
                    )
                  }
                >
                  <Text style={[styles.forgotLink, { color: colors.primary }]}>Forgot?</Text>
                </TouchableOpacity>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: colors.bgInput, borderColor: colors.border },
                  passwordFocused && { borderColor: colors.primary, backgroundColor: colors.primarySurface },
                ]}
              >
                <TextInput
                  style={[styles.input, { flex: 1, color: colors.textPrimary }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={19}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Sign in button */}
          <View style={styles.ctaSection}>
            <Animated.View style={{ transform: [{ scale: btnScale }] }}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
                onPress={handleSignIn}
                onPressIn={pressIn}
                onPressOut={pressOut}
                disabled={isLoading}
                activeOpacity={1}
              >
                {isLoading ? (
                  <DotsLoader color="#fff" />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: colors.white }]}>Log in</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            {hasSavedBiometrics && (
              <TouchableOpacity
                style={[styles.biometricBtn, { borderColor: colors.primary, backgroundColor: colors.primarySurface }]}
                onPress={handleBiometricSignIn}
                disabled={isLoading}
                activeOpacity={0.8}
              >
                <BiometricIcon type={biometricType} size={22} color={colors.primary} />
                <Text style={[styles.biometricText, { color: colors.primary }]}>Log in with {biometricType}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.textMuted }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {/* Sign up */}
          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: colors.primary }]}
            onPress={() => router.push("/(auth)/signup")}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>Create an account</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function DotsLoader({ color }: { color: string }) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    [dot1, dot2, dot3].forEach((dot, i) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 130),
          Animated.timing(dot, {
            toValue: -5,
            duration: 220,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 220,
            useNativeDriver: true,
          }),
          Animated.delay(500),
        ]),
      ).start();
    });
  }, [dot1, dot2, dot3]);

  return (
    <View
      style={{ flexDirection: "row", gap: 6, alignItems: "center", height: 20 }}
    >
      {[dot1, dot2, dot3].map((dot, i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: color,
            transform: [{ translateY: dot }],
          }}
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
  pinRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginBottom: 36,
  },
  pinBox: {
    width: 46,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    textAlign: "center",
    fontSize: 22,
    fontWeight: "800",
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
