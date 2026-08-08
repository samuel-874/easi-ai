import { Colors } from "@/constants/colors";
import { useAuth } from "@/lib/auth-context";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  isBiometricLoginEnabled,
  loadBiometricCredentials,
  saveBiometricCredentials,
} from "@/lib/biometrics";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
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
  const { signIn, refreshProfile } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState("Biometrics");

  const btnScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    async function checkBio() {
      const { supported, enrolled, type } = await checkBiometricSupport();
      const hasCredentials = await isBiometricLoginEnabled();
      setBiometricType(type);
      setBiometricAvailable(supported && enrolled && hasCredentials);
    }
    checkBio();
  }, []);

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

  const promptBiometricEnrollment = async (
    userEmail: string,
    userPw: string,
  ) => {
    const { supported, enrolled, type } = await checkBiometricSupport();
    if (!supported || !enrolled) return;

    const alreadyEnabled = await isBiometricLoginEnabled();
    if (alreadyEnabled) return;

    Alert.alert(
      `Enable ${type}?`,
      `Would you like to enable ${type} for faster logins in the future?`,
      [
        { text: "Not Now", style: "cancel" },
        {
          text: "Enable",
          onPress: async () => {
            const ok = await authenticateWithBiometrics(
              `Verify to enable ${type}`,
            );
            if (ok) {
              await saveBiometricCredentials(userEmail, userPw);
              toast.success(
                `${type} Enabled`,
                `You can now log in using ${type}.`,
              );
            }
          },
        },
      ],
    );
  };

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
      toast.success("Welcome Back", "Logged in successfully.");
      await ensureVirtualAccount();
      await refreshProfile();
      await promptBiometricEnrollment(email.trim(), password.trim());
      router.replace("/(app)/chat");
    }
  };

  const ensureVirtualAccount = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return;

    const { data: profile } = await supabase
      .from("profiles")
      .select("account_number, first_name, last_name, phone")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.account_number) return;

    const { data: provisioningData, error: provisioningError } =
      await supabase.functions.invoke("create-virtual-account", {
        body: {
          email: user.email,
          firstName: profile?.first_name,
          lastName: profile?.last_name,
          phone: profile?.phone,
        },
        headers: sessionData.session?.access_token
          ? { Authorization: `Bearer ${sessionData.session.access_token}` }
          : undefined,
      });

    if (provisioningError || provisioningData?.success === false) {
      console.log(
        "Virtual account login provisioning error:",
        provisioningError ?? provisioningData,
      );
    }
  };

  const handleBiometricSignIn = async () => {
    const creds = await loadBiometricCredentials();
    if (!creds) {
      toast.info(
        "Notice",
        "No biometric credentials saved. Please log in with password first.",
      );
      return;
    }

    const authenticated = await authenticateWithBiometrics(
      `Log in with ${biometricType}`,
    );
    if (authenticated) {
      setIsLoading(true);
      const { error } = await signIn(creds.email, creds.password);
      setIsLoading(false);

      if (error) {
        toast.error("Biometric Sign In Failed", "Please log in with password.");
      } else {
        toast.success(
          "Authenticated",
          `Successfully logged in via ${biometricType}.`,
        );
        router.replace("/(app)/chat");
      }
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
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
            <View style={styles.logoWrap}>
              <View style={styles.logoSquare}>
                <Text style={styles.logoE}>e</Text>
              </View>
              <View style={styles.logoDot} />
            </View>
            <Text style={styles.brandName}>easi</Text>
          </View>

          {/* Hero headline */}
          <View style={styles.heroSection}>
            <Text style={styles.heroTitle}>Your money,{"\n"}your words.</Text>
            <Text style={styles.heroSub}>
              Bank by chatting. No menus, no forms — just type.
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email</Text>
              <View
                style={[
                  styles.inputWrap,
                  emailFocused && styles.inputWrapFocused,
                ]}
              >
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Password</Text>
                <TouchableOpacity
                  onPress={() =>
                    toast.info(
                      "Reset Password",
                      "Password reset instructions sent if email exists.",
                    )
                  }
                >
                  <Text style={styles.forgotLink}>Forgot?</Text>
                </TouchableOpacity>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  passwordFocused && styles.inputWrapFocused,
                ]}
              >
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={Colors.textMuted}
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
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Sign in button */}
          <View style={styles.ctaSection}>
            <Animated.View style={{ transform: [{ scale: btnScale }] }}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleSignIn}
                onPressIn={pressIn}
                onPressOut={pressOut}
                disabled={isLoading}
                activeOpacity={1}
              >
                {isLoading ? (
                  <DotsLoader color="#fff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Log in</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            {/* Biometric */}
            {biometricAvailable && (
              <TouchableOpacity
                style={styles.biometricBtn}
                onPress={handleBiometricSignIn}
              >
                <Ionicons
                  name="finger-print"
                  size={20}
                  color={Colors.primary}
                />
                <Text style={styles.biometricText}>Use {biometricType}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Sign up */}
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.push("/(auth)/signup")}
          >
            <Text style={styles.secondaryBtnText}>Create an account</Text>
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
    backgroundColor: Colors.bg,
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
    marginBottom: 48,
  },
  logoWrap: { position: "relative" },
  logoSquare: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  logoE: {
    fontSize: 22,
    fontWeight: "800",
    color: Colors.accent,
    letterSpacing: -0.5,
  },
  logoDot: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.accent,
    bottom: -2,
    right: -2,
    borderWidth: 2,
    borderColor: Colors.bg,
  },
  brandName: {
    fontSize: 22,
    fontWeight: "800",
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },

  // Hero
  heroSection: {
    marginBottom: 44,
  },
  heroTitle: {
    fontSize: 40,
    fontWeight: "800",
    color: Colors.textPrimary,
    letterSpacing: -1.5,
    lineHeight: 46,
    marginBottom: 12,
  },
  heroSub: {
    fontSize: 16,
    color: Colors.textSecondary,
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
    color: Colors.textPrimary,
    letterSpacing: 0.1,
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.primary,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgInput,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    height: 54,
  },
  inputWrapFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: Colors.textPrimary,
  },
  eyeBtn: { padding: 4 },

  // CTA
  ctaSection: { gap: 14, marginBottom: 32 },
  primaryBtn: {
    height: 58,
    borderRadius: 100,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: Colors.white,
    letterSpacing: 0.2,
  },
  biometricBtn: {
    height: 54,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: Colors.borderMedium,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.bg,
  },
  biometricText: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.textSecondary,
  },

  // Divider
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  dividerText: { fontSize: 13, color: Colors.textMuted, fontWeight: "500" },

  // Secondary
  secondaryBtn: {
    height: 58,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryBtnText: {
    fontSize: 16,
    fontWeight: "700",
    color: Colors.primary,
  },
});
