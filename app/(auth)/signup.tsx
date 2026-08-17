import { Colors } from "@/constants/colors";
import { useAuth } from "@/lib/auth-context";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  saveBiometricCredentials,
} from "@/lib/biometrics";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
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

const STEPS = [
  { label: "About you", subtitle: "Let's get started." },
  { label: "Security", subtitle: "Keep your account safe." },
  { label: "Your PIN", subtitle: "One last step." },
];

export default function SignUpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signUp, refreshProfile } = useAuth();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pin, setPin] = useState(["", "", "", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const pinRefs = useRef<(TextInput | null)[]>([]);
  const btnScale = useRef(new Animated.Value(1)).current;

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

  const handleNext = async () => {
    if (step === 0) {
      if (
        !firstName.trim() ||
        !lastName.trim() ||
        !email.trim() ||
        !phone.trim()
      ) {
        toast.warning(
          "Details Required",
          "Please fill in all personal details.",
        );
        return;
      }
      setStep(1);
    } else if (step === 1) {
      if (password.length < 8) {
        toast.warning(
          "Weak Password",
          "Password must be at least 8 characters long.",
        );
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Password Mismatch", "Passwords do not match.");
        return;
      }
      setStep(2);
    } else {
      // Step 2: Finish Signup
      const pinStr = pin.join("");
      if (pinStr.length < 6) {
        toast.warning(
          "PIN Required",
          "Please complete your 6-digit transaction PIN.",
        );
        return;
      }

      setIsLoading(true);
      const { error, session } = await signUp(email.trim(), password.trim(), {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        pin: pinStr,
      });

      if (error) {
        setIsLoading(false);
        toast.error(
          "Sign Up Failed",
          error.message || "Could not create account",
        );
        return;
      }

      // Show success toast!
      toast.success(
        "Account Created Successfully",
        "Welcome to Easi! Your virtual bank details are being set up.",
      );

      // Try triggering virtual account creation Edge Function
      try {
        const sessionToken =
          session?.access_token ??
          (await supabase.auth.getSession()).data.session?.access_token;
        await supabase.functions.invoke("create-virtual-account", {
          body: {
            email: email.trim(),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phone: phone.trim(),
            pin: pinStr,
          },
          headers: sessionToken
            ? { Authorization: `Bearer ${sessionToken}` }
            : undefined,
        });
      } catch (e) {
        console.log("Virtual account creation background call error:", e);
      }

      await refreshProfile();

      setIsLoading(false);

      // Check Biometrics Prompt
      const { supported, enrolled, type } = await checkBiometricSupport();
      if (supported && enrolled) {
        Alert.alert(
          `Enable ${type}?`,
          `Would you like to enable ${type} to quickly access Easi in the future?`,
          [
            {
              text: "Skip",
              style: "cancel",
              onPress: () => router.replace("/(app)/chat"),
            },
            {
              text: "Enable",
              onPress: async () => {
                const ok = await authenticateWithBiometrics(
                  `Verify to enable ${type}`,
                );
                if (ok) {
                  await saveBiometricCredentials(email.trim(), password.trim());
                  toast.success(
                    `${type} Enabled`,
                    `You can now log in using ${type}.`,
                  );
                }
                router.replace("/(app)/chat");
              },
            },
          ],
        );
      } else {
        router.replace("/(app)/chat");
      }
    }
  };

  const handlePinInput = (val: string, idx: number) => {
    const p = [...pin];
    p[idx] = val;
    setPin(p);
    if (val && idx < 5) pinRefs.current[idx + 1]?.focus();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Top nav */}
        <View style={styles.topNav}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => (step > 0 ? setStep(step - 1) : router.back())}
          >
            <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
          </TouchableOpacity>

          {/* Step pills */}
          <View style={styles.stepPills}>
            {STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.stepPill,
                  i <= step && styles.stepPillActive,
                  i < step && styles.stepPillDone,
                ]}
              />
            ))}
          </View>

          <Text style={styles.stepCount}>
            {step + 1}/{STEPS.length}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Heading */}
          <View style={styles.heading}>
            <Text style={styles.headingLabel}>{STEPS[step].subtitle}</Text>
            <Text style={styles.headingTitle}>{STEPS[step].label}</Text>
          </View>

          {/* Steps */}
          {step === 0 && (
            <PersonalStep
              firstName={firstName}
              setFirstName={setFirstName}
              lastName={lastName}
              setLastName={setLastName}
              email={email}
              setEmail={setEmail}
              phone={phone}
              setPhone={setPhone}
            />
          )}
          {step === 1 && (
            <SecurityStep
              password={password}
              setPassword={setPassword}
              confirmPassword={confirmPassword}
              setConfirmPassword={setConfirmPassword}
              showPw={showPw}
              setShowPw={setShowPw}
            />
          )}
          {step === 2 && (
            <PinStep pin={pin} onInput={handlePinInput} pinRefs={pinRefs} />
          )}

          {/* CTA */}
          <Animated.View
            style={[styles.ctaWrap, { transform: [{ scale: btnScale }] }]}
          >
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleNext}
              onPressIn={pressIn}
              onPressOut={pressOut}
              disabled={isLoading}
              activeOpacity={1}
            >
              <Text style={styles.primaryBtnText}>
                {isLoading
                  ? "Creating account…"
                  : step === STEPS.length - 1
                    ? "Create Account"
                    : "Continue"}
              </Text>
              {!isLoading && (
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              )}
            </TouchableOpacity>
          </Animated.View>

          {step === 0 && (
            <View style={styles.signinRow}>
              <Text style={styles.signinText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => router.back()}>
                <Text style={styles.signinLink}>Log in</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Step Components ──────────────────────────────────────────────────────────

function PersonalStep({
  firstName,
  setFirstName,
  lastName,
  setLastName,
  email,
  setEmail,
  phone,
  setPhone,
}: any) {
  return (
    <View style={steps.container}>
      <View style={steps.row}>
        <View style={steps.half}>
          <Field
            label="First name"
            value={firstName}
            onChange={setFirstName}
            placeholder="Adaeze"
          />
        </View>
        <View style={steps.half}>
          <Field
            label="Last name"
            value={lastName}
            onChange={setLastName}
            placeholder="Nwosu"
          />
        </View>
      </View>
      <Field
        label="Email address"
        value={email}
        onChange={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
      />
      <Field
        label="Phone number"
        value={phone}
        onChange={setPhone}
        placeholder="080 123 4567"
        keyboardType="phone-pad"
      />
    </View>
  );
}

function SecurityStep({
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  showPw,
  setShowPw,
}: any) {
  const strength = getStrength(password);
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][strength] ?? "";
  const strengthColor =
    [
      "",
      Colors.accentRed,
      Colors.accentAmber,
      Colors.primary,
      Colors.accentGreen,
    ][strength] ?? Colors.border;

  return (
    <View style={steps.container}>
      <View>
        <View style={steps.labelRow}>
          <Text style={steps.label}>Password</Text>
          {password.length > 0 && (
            <Text style={[steps.strengthLabel, { color: strengthColor }]}>
              {strengthLabel}
            </Text>
          )}
        </View>
        <View style={steps.inputWrap}>
          <TextInput
            style={[steps.input, { flex: 1 }]}
            value={password}
            onChangeText={setPassword}
            placeholder="Create a strong password"
            placeholderTextColor={Colors.textMuted}
            secureTextEntry={!showPw}
            autoCapitalize="none"
          />
          <TouchableOpacity
            onPress={() => setShowPw(!showPw)}
            style={{ padding: 4 }}
          >
            <Ionicons
              name={showPw ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={Colors.textMuted}
            />
          </TouchableOpacity>
        </View>
        {password.length > 0 && (
          <View style={steps.strengthBars}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  steps.strengthBar,
                  i < strength && { backgroundColor: strengthColor },
                ]}
              />
            ))}
          </View>
        )}
      </View>
      <Field
        label="Confirm password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Repeat your password"
        secure={!showPw}
      />
      {confirmPassword.length > 0 && password !== confirmPassword && (
        <View style={steps.errorRow}>
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={Colors.accentRed}
          />
          <Text style={steps.errorText}>Passwords do not match</Text>
        </View>
      )}

      {/* Requirements */}
      <View style={steps.requirements}>
        {[
          { label: "At least 8 characters", met: password.length >= 8 },
          { label: "One uppercase letter", met: /[A-Z]/.test(password) },
          { label: "One number", met: /\d/.test(password) },
        ].map((r) => (
          <View key={r.label} style={steps.reqRow}>
            <Ionicons
              name={r.met ? "checkmark-circle" : "ellipse-outline"}
              size={14}
              color={r.met ? Colors.accentGreen : Colors.textMuted}
            />
            <Text
              style={[steps.reqText, r.met && { color: Colors.accentGreen }]}
            >
              {r.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PinStep({ pin, onInput, pinRefs }: any) {
  return (
    <View style={steps.pinContainer}>
      <View style={steps.pinIconWrap}>
        <Ionicons name="shield-checkmark" size={28} color={Colors.primary} />
      </View>
      <Text style={steps.pinDesc}>
        This 6-digit PIN will be used to confirm transfers and log in quickly.
      </Text>
      <View style={steps.pinRow}>
        {pin.map((digit: string, idx: number) => (
          <TextInput
            key={idx}
            ref={(r) => {
              pinRefs.current[idx] = r;
            }}
            style={[steps.pinBox, digit ? steps.pinBoxFilled : null]}
            value={digit}
            onChangeText={(v) => onInput(v, idx)}
            keyboardType="number-pad"
            maxLength={1}
            secureTextEntry
            selectTextOnFocus
          />
        ))}
      </View>
      <Text style={steps.pinHint}>
        Your PIN is encrypted and never stored in plain text.
      </Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboardType,
  secure,
}: any) {
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <Text style={steps.label}>{label}</Text>
      <View style={[steps.inputWrap, focused && steps.inputFocused]}>
        <TextInput
          style={steps.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          keyboardType={keyboardType || "default"}
          secureTextEntry={!!secure}
          autoCapitalize="none"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
    </View>
  );
}

function getStrength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[!@#$%^&*]/.test(pw)) s++;
  return s;
}

const steps = StyleSheet.create({
  container: { gap: 18, marginBottom: 32 },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  inputWrap: {
    height: 54,
    borderRadius: 14,
    backgroundColor: Colors.bgInput,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  inputFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: Colors.textPrimary,
  },
  strengthLabel: { fontSize: 12, fontWeight: "700" },
  strengthBars: { flexDirection: "row", gap: 5, marginTop: 8 },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  errorText: { fontSize: 12, color: Colors.accentRed, fontWeight: "500" },
  requirements: { gap: 8 },
  reqRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  reqText: { fontSize: 13, color: Colors.accentGreen, fontWeight: "500" },

  // PIN
  pinContainer: { alignItems: "center", gap: 18, marginBottom: 32 },
  pinIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: Colors.primaryMuted,
    justifyContent: "center",
    alignItems: "center",
  },
  pinDesc: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 21,
  },
  pinRow: { flexDirection: "row", gap: 10 },
  pinBox: {
    width: 46,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgInput,
    textAlign: "center",
    fontSize: 20,
    color: Colors.textPrimary,
    fontWeight: "800",
  },
  pinBoxFilled: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  pinHint: { fontSize: 12, color: Colors.textMuted, textAlign: "center" },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: Colors.bg },

  // Top nav
  topNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.bgSurface,
    justifyContent: "center",
    alignItems: "center",
  },
  stepPills: { flexDirection: "row", gap: 6 },
  stepPill: {
    width: 24,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  stepPillActive: { backgroundColor: Colors.primaryLight },
  stepPillDone: { backgroundColor: Colors.primary },
  stepCount: { fontSize: 13, fontWeight: "700", color: Colors.textSecondary },

  // Scroll
  scroll: { paddingHorizontal: 28, paddingTop: 28, flexGrow: 1 },

  // Heading
  heading: { marginBottom: 36 },
  headingLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.textMuted,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  headingTitle: {
    fontSize: 34,
    fontWeight: "800",
    color: Colors.textPrimary,
    letterSpacing: -1,
  },

  // CTA
  ctaWrap: { marginBottom: 24 },
  primaryBtn: {
    height: 58,
    borderRadius: 100,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: Colors.white,
    letterSpacing: 0.2,
  },

  signinRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  signinText: { fontSize: 14, color: Colors.textSecondary },
  signinLink: { fontSize: 14, fontWeight: "700", color: Colors.primary },
});
