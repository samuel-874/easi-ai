import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import PinInput, { PinInputRef } from "@/components/ui/pin-input";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  saveBiometricCredentials,
} from "@/lib/biometrics";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useRef, useState } from "react";
import {
  Alert,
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
  withTiming,
  FadeIn,
  SlideInRight,
  SlideOutLeft,
} from "react-native-reanimated";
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
  const { colors, theme } = useTheme();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [pinValue, setPinValue] = useState("");
  const [confirmPinValue, setConfirmPinValue] = useState("");
  const [pinError, setPinError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Refs for form chaining
  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const confirmPwRef = useRef<TextInput>(null);
  const confirmPinRef = useRef<PinInputRef>(null);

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

  const handleNext = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (step === 0) {
      if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim()) {
        toast.warning("Details Required", "Please fill in all personal details.");
        return;
      }
      setStep(1);
    } else if (step === 1) {
      if (password.length < 8) {
        toast.warning("Weak Password", "Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Password Mismatch", "Passwords do not match.");
        return;
      }
      setStep(2);
    } else {
      if (pinValue.length < 6) {
        toast.warning("PIN Required", "Please enter your 6-digit transaction PIN.");
        return;
      }
      if (confirmPinValue.length < 6) {
        toast.warning("Confirm PIN Required", "Please confirm your 6-digit transaction PIN.");
        return;
      }
      if (pinValue !== confirmPinValue) {
        setPinError(true);
        setTimeout(() => setPinError(false), 600);
        toast.error("PIN Mismatch", "The PINs you entered do not match. Please try again.");
        return;
      }

      setIsLoading(true);
      const { error, session } = await signUp(email.trim(), password.trim(), {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        pin: pinValue,
      });

      if (error) {
        setIsLoading(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        toast.error("Sign Up Failed", error.message || "Could not create account");
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Account Created Successfully", "Welcome to Easi! Your virtual bank details are being set up.");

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
            pin: pinValue,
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
                const ok = await authenticateWithBiometrics(`Verify to enable ${type}`);
                if (ok) {
                  await saveBiometricCredentials(email.trim(), password.trim());
                  toast.success(`${type} Enabled`, `You can now log in using ${type}.`);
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

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step > 0) {
      setStep(step - 1);
    } else {
      router.back();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {/* Top nav */}
        <View style={[styles.topNav, { borderBottomColor: colors.border }]}>
          <Pressable
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: colors.bgSurface },
              pressed && { opacity: 0.7 },
            ]}
            onPress={handleBack}
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.stepPills}>
            {STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.stepPill,
                  { backgroundColor: colors.border },
                  i <= step && { backgroundColor: colors.primaryLight },
                  i < step && { backgroundColor: colors.primary },
                ]}
              />
            ))}
          </View>

          <Text style={[styles.stepCount, { color: colors.textSecondary }]}>
            {step + 1}/{STEPS.length}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Heading */}
          <View style={styles.heading}>
            <Text style={[styles.headingLabel, { color: colors.textMuted }]}>{STEPS[step].subtitle}</Text>
            <Text style={[styles.headingTitle, { color: colors.textPrimary }]}>{STEPS[step].label}</Text>
          </View>

          {/* Steps with animation */}
          {step === 0 && (
            <Animated.View entering={FadeIn.duration(300)} key="step-0">
              <PersonalStep
                firstName={firstName}
                setFirstName={setFirstName}
                lastName={lastName}
                setLastName={setLastName}
                email={email}
                setEmail={setEmail}
                phone={phone}
                setPhone={setPhone}
                lastNameRef={lastNameRef}
                emailRef={emailRef}
                phoneRef={phoneRef}
              />
            </Animated.View>
          )}
          {step === 1 && (
            <Animated.View entering={SlideInRight.duration(300)} key="step-1">
              <SecurityStep
                password={password}
                setPassword={setPassword}
                confirmPassword={confirmPassword}
                setConfirmPassword={setConfirmPassword}
                showPw={showPw}
                setShowPw={setShowPw}
                confirmPwRef={confirmPwRef}
                onSubmit={handleNext}
              />
            </Animated.View>
          )}
          {step === 2 && (
            <Animated.View entering={SlideInRight.duration(300)} key="step-2">
              <PinStep
                pinValue={pinValue}
                setPinValue={setPinValue}
                confirmPinValue={confirmPinValue}
                setConfirmPinValue={setConfirmPinValue}
                pinError={pinError}
                confirmPinRef={confirmPinRef}
              />
            </Animated.View>
          )}

          {/* CTA */}
          <Animated.View style={[styles.ctaWrap, btnAnimatedStyle]}>
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
              onPress={handleNext}
              onPressIn={pressIn}
              onPressOut={pressOut}
              disabled={isLoading}
              android_ripple={{ color: colors.primaryLight }}
            >
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                {isLoading
                  ? "Creating account…"
                  : step === STEPS.length - 1
                    ? "Create Account"
                    : "Continue"}
              </Text>
              {!isLoading && (
                <Ionicons name="arrow-forward" size={18} color={colors.white} />
              )}
            </Pressable>
          </Animated.View>

          {step === 0 && (
            <View style={styles.signinRow}>
              <Text style={[styles.signinText, { color: colors.textSecondary }]}>Already have an account? </Text>
              <Pressable onPress={() => router.back()}>
                <Text style={[styles.signinLink, { color: colors.primary }]}>Log in</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Step Components ──────────────────────────────────────────────────────────

function PersonalStep({
  firstName, setFirstName,
  lastName, setLastName,
  email, setEmail,
  phone, setPhone,
  lastNameRef, emailRef, phoneRef,
}: any) {
  const { colors } = useTheme();

  return (
    <View style={stepStyles.container}>
      <View style={stepStyles.row}>
        <View style={stepStyles.half}>
          <Field
            label="First name"
            value={firstName}
            onChange={setFirstName}
            placeholder="Adaeze"
            textContentType="givenName"
            autoComplete="given-name"
            returnKeyType="next"
            onSubmitEditing={() => lastNameRef?.current?.focus()}
          />
        </View>
        <View style={stepStyles.half}>
          <Field
            ref={lastNameRef}
            label="Last name"
            value={lastName}
            onChange={setLastName}
            placeholder="Nwosu"
            textContentType="familyName"
            autoComplete="family-name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef?.current?.focus()}
          />
        </View>
      </View>
      <Field
        ref={emailRef}
        label="Email address"
        value={email}
        onChange={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef?.current?.focus()}
      />
      <Field
        ref={phoneRef}
        label="Phone number"
        value={phone}
        onChange={setPhone}
        placeholder="080 123 4567"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        returnKeyType="done"
      />
    </View>
  );
}

function SecurityStep({
  password, setPassword,
  confirmPassword, setConfirmPassword,
  showPw, setShowPw,
  confirmPwRef, onSubmit,
}: any) {
  const { colors } = useTheme();
  const strength = getStrength(password);
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][strength] ?? "";
  const strengthColor = [
    "",
    colors.accentRed,
    colors.accentAmber,
    colors.primary,
    colors.accentGreen,
  ][strength] ?? colors.border;

  const [pwFocused, setPwFocused] = useState(false);

  return (
    <View style={stepStyles.container}>
      <View>
        <View style={stepStyles.labelRow}>
          <Text style={[stepStyles.label, { color: colors.textPrimary }]}>Password</Text>
          {password.length > 0 && (
            <Text style={[stepStyles.strengthLabel, { color: strengthColor }]}>
              {strengthLabel}
            </Text>
          )}
        </View>
        <View style={[
          stepStyles.inputWrap,
          { backgroundColor: colors.bgInput, borderColor: colors.border },
          pwFocused && { borderColor: colors.primary, backgroundColor: colors.primarySurface },
        ]}>
          <TextInput
            style={[stepStyles.input, { flex: 1, color: colors.textPrimary }]}
            value={password}
            onChangeText={setPassword}
            placeholder="Create a strong password"
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!showPw}
            autoCapitalize="none"
            textContentType="newPassword"
            autoComplete="new-password"
            returnKeyType="next"
            onSubmitEditing={() => confirmPwRef?.current?.focus()}
            onFocus={() => setPwFocused(true)}
            onBlur={() => setPwFocused(false)}
          />
          <Pressable onPress={() => setShowPw(!showPw)} style={{ padding: 4 }}>
            <Ionicons
              name={showPw ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.textMuted}
            />
          </Pressable>
        </View>
        {password.length > 0 && (
          <View style={stepStyles.strengthBars}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  stepStyles.strengthBar,
                  { backgroundColor: colors.border },
                  i < strength && { backgroundColor: strengthColor },
                ]}
              />
            ))}
          </View>
        )}
      </View>
      <Field
        ref={confirmPwRef}
        label="Confirm password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Repeat your password"
        secure={!showPw}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      {confirmPassword.length > 0 && password !== confirmPassword && (
        <View style={stepStyles.errorRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.accentRed} />
          <Text style={[stepStyles.errorText, { color: colors.accentRed }]}>Passwords do not match</Text>
        </View>
      )}

      {/* Requirements */}
      <View style={stepStyles.requirements}>
        {[
          { label: "At least 8 characters", met: password.length >= 8 },
          { label: "One uppercase letter", met: /[A-Z]/.test(password) },
          { label: "One number", met: /\d/.test(password) },
        ].map((r) => (
          <View key={r.label} style={stepStyles.reqRow}>
            <Ionicons
              name={r.met ? "checkmark-circle" : "ellipse-outline"}
              size={14}
              color={r.met ? colors.accentGreen : colors.textMuted}
            />
            <Text style={[stepStyles.reqText, { color: r.met ? colors.accentGreen : colors.textMuted }]}>
              {r.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PinStep({
  pinValue,
  setPinValue,
  confirmPinValue,
  setConfirmPinValue,
  pinError,
  confirmPinRef,
}: {
  pinValue: string;
  setPinValue: (v: string) => void;
  confirmPinValue: string;
  setConfirmPinValue: (v: string) => void;
  pinError: boolean;
  confirmPinRef: React.RefObject<PinInputRef | null>;
}) {
  const { colors } = useTheme();

  return (
    <View style={stepStyles.pinContainer}>
      <View style={[stepStyles.pinIconWrap, { backgroundColor: colors.primaryMuted }]}>
        <Ionicons name="shield-checkmark" size={28} color={colors.primary} />
      </View>
      <Text style={[stepStyles.pinDesc, { color: colors.textSecondary }]}>
        This 6-digit PIN will be used to authorize transfers and secure your account.
      </Text>

      <View style={stepStyles.pinFieldGroup}>
        <Text style={[stepStyles.pinFieldLabel, { color: colors.textPrimary }]}>
          Create 6-Digit PIN
        </Text>
        <PinInput
          value={pinValue}
          onChange={setPinValue}
          onComplete={() => confirmPinRef.current?.focus()}
          autoFocus
        />
      </View>

      <View style={stepStyles.pinFieldGroup}>
        <Text style={[stepStyles.pinFieldLabel, { color: colors.textPrimary }]}>
          Confirm 6-Digit PIN
        </Text>
        <PinInput
          inputRef={confirmPinRef}
          value={confirmPinValue}
          onChange={setConfirmPinValue}
          error={pinError}
        />
      </View>

      {confirmPinValue.length === 6 && (
        <View style={stepStyles.pinMatchRow}>
          {pinValue === confirmPinValue ? (
            <>
              <Ionicons name="checkmark-circle" size={15} color={colors.accentGreen} />
              <Text style={[stepStyles.pinMatchText, { color: colors.accentGreen }]}>
                PINs match
              </Text>
            </>
          ) : (
            <>
              <Ionicons name="alert-circle-outline" size={15} color={colors.accentRed} />
              <Text style={[stepStyles.pinMatchText, { color: colors.accentRed }]}>
                PINs do not match
              </Text>
            </>
          )}
        </View>
      )}

      <Text style={[stepStyles.pinHint, { color: colors.textMuted }]}>
        Your PIN is encrypted and never stored in plain text.
      </Text>
    </View>
  );
}

const Field = React.forwardRef<TextInput, any>(({
  label, value, onChange, placeholder, keyboardType, secure,
  textContentType, autoComplete, returnKeyType, onSubmitEditing,
}, ref) => {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View>
      <Text style={[stepStyles.label, { color: colors.textPrimary }]}>{label}</Text>
      <View style={[
        stepStyles.inputWrap,
        { backgroundColor: colors.bgInput, borderColor: colors.border },
        focused && { borderColor: colors.primary, backgroundColor: colors.primarySurface },
      ]}>
        <TextInput
          ref={ref}
          style={[stepStyles.input, { color: colors.textPrimary }]}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType || "default"}
          secureTextEntry={!!secure}
          autoCapitalize="none"
          textContentType={textContentType}
          autoComplete={autoComplete}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
    </View>
  );
});
Field.displayName = "Field";

function getStrength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[!@#$%^&*]/.test(pw)) s++;
  return s;
}

const stepStyles = StyleSheet.create({
  container: { gap: 18, marginBottom: 32 },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  label: {
    fontSize: 13,
    fontWeight: "700",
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
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  strengthLabel: { fontSize: 12, fontWeight: "700" },
  strengthBars: { flexDirection: "row", gap: 5, marginTop: 8 },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  errorText: { fontSize: 12, fontWeight: "500" },
  requirements: { gap: 8 },
  reqRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  reqText: { fontSize: 13, fontWeight: "500" },

  // PIN
  pinContainer: { alignItems: "center", gap: 18, marginBottom: 28 },
  pinIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  pinDesc: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    paddingHorizontal: 8,
  },
  pinFieldGroup: {
    alignItems: "center",
    gap: 8,
    width: "100%",
  },
  pinFieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  pinMatchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pinMatchText: {
    fontSize: 13,
    fontWeight: "600",
  },
  pinHint: { fontSize: 12, textAlign: "center", marginTop: 4 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },

  topNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  stepPills: { flexDirection: "row", gap: 6 },
  stepPill: {
    width: 24,
    height: 4,
    borderRadius: 2,
  },
  stepCount: { fontSize: 13, fontWeight: "700" },

  scroll: { paddingHorizontal: 28, paddingTop: 28, flexGrow: 1 },

  heading: { marginBottom: 36 },
  headingLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  headingTitle: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },

  ctaWrap: { marginBottom: 24 },
  primaryBtn: {
    height: 58,
    borderRadius: 100,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  signinRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  signinText: { fontSize: 14 },
  signinLink: { fontSize: 14, fontWeight: "700" },
});
