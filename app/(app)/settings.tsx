import { useAuth } from "@/lib/auth-context";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  clearBiometricCredentials,
  isBiometricLoginEnabled,
  setBiometricEnabledFlag,
  saveTransferPin,
  clearTransferPin,
} from "@/lib/biometrics";
import { AppTheme, SettingsService } from "@/lib/services/settings-service";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme-context";
import { useProductTour } from "@/lib/product-tour-context";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { BiometricIcon } from "@/components/ui/biometric-icon";
import PinInput from "@/components/ui/pin-input";
import { verifyPin } from "@/lib/pin";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetModal, BottomSheetView, BottomSheetBackdrop } from "@gorhom/bottom-sheet";
import { BlurView } from "expo-blur";

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, updatePin, refreshProfile } = useAuth();
  const { theme, resolvedTheme, colors, setTheme } = useTheme();
  const { openTour } = useProductTour();
  const toast = useToast();

  const [settingsService] = useState(() => new SettingsService());
  const [passwordFreeEnabled, setPasswordFreeEnabled] = useState(false);
  const [biometricType, setBiometricType] = useState("Biometrics");
  const [biometricSupported, setBiometricSupported] = useState(false);

  // PIN Reset states
  const [currentPinValue, setCurrentPinValue] = useState("");
  const [newPinValue, setNewPinValue] = useState("");
  const [confirmPinValue, setConfirmPinValue] = useState("");
  const [isSubmittingPin, setIsSubmittingPin] = useState(false);

  // Biometric PIN entry states
  const [bioPinValue, setBioPinValue] = useState("");
  const [bioPinError, setBioPinError] = useState(false);
  const [isEnablingBio, setIsEnablingBio] = useState(false);

  // Password Reset states
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwText, setShowPwText] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);

  // Bottom Sheet refs
  const pinSheetRef = useRef<BottomSheetModal>(null);
  const passwordSheetRef = useRef<BottomSheetModal>(null);
  const pinSnapPoints = useMemo(() => ['70%'], []);
  const passwordSnapPoints = useMemo(() => ['55%'], []);
  const bioPinSheetRef = useRef<BottomSheetModal>(null);
  const bioPinSnapPoints = useMemo(() => ['55%'], []);

  // Password input refs for chaining
  const confirmPwRef = useRef<TextInput>(null);

  useEffect(() => {
    async function loadSettings() {
      const enabledSettings = await settingsService.isPasswordFreeLoginEnabled();
      const enabledSecureStore = await isBiometricLoginEnabled();
      setPasswordFreeEnabled(enabledSettings || enabledSecureStore || !!profile?.biometric_enabled);

      const { supported, enrolled, type } = await checkBiometricSupport();
      setBiometricType(type);
      setBiometricSupported(supported && enrolled);
    }
    loadSettings();
  }, [settingsService, profile?.biometric_enabled]);

  const handleTogglePasswordFree = async (val: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (val) {
      if (!biometricSupported) {
        toast.warning("Biometrics Unavailable", `Your device does not have ${biometricType} enabled or supported.`);
        return;
      }

      // Show PIN entry bottom sheet
      setBioPinValue("");
      setBioPinError(false);
      setIsEnablingBio(false);
      bioPinSheetRef.current?.present();
    } else {
      let ok = true;
      if (biometricSupported) {
        ok = await authenticateWithBiometrics(`Verify identity to disable ${biometricType}`, true);
      }
      if (ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setPasswordFreeEnabled(false);
        await settingsService.setPasswordFreeLoginEnabled(false);
        await clearBiometricCredentials();
        await clearTransferPin();

        if (user?.id) {
          await supabase.from("profiles").update({ biometric_enabled: false }).eq("id", user.id);
          await refreshProfile();
        }

        toast.info("Disabled", `${biometricType} authorization has been disabled.`);
      } else {
        setPasswordFreeEnabled(true);
        toast.error("Verification Failed", `Could not disable ${biometricType} without successful verification.`);
      }
    }
  };

  const handleBiometricPinComplete = async (enteredPin: string) => {
    if (!user) return;
    setIsEnablingBio(true);

    try {
      // Verify PIN against profile hash
      if (profile?.pin_hash) {
        if (!verifyPin(enteredPin, profile.pin_hash)) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setBioPinValue("");
          setBioPinError(true);
          setTimeout(() => setBioPinError(false), 600);
          toast.error("Incorrect PIN", "The transaction PIN you entered is invalid.");
          setIsEnablingBio(false);
          return;
        }
      } else {
        // User has no PIN yet — save it first
        const { error } = await updatePin(enteredPin);
        if (error) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setBioPinValue("");
          setBioPinError(true);
          setTimeout(() => setBioPinError(false), 600);
          toast.error("PIN Error", error.message || "Could not save transaction PIN.");
          setIsEnablingBio(false);
          return;
        }
        toast.success("PIN Saved", "Your transaction PIN has been set.");
      }

      // PIN verified — now scan biometrics
      const ok = await authenticateWithBiometrics(`Verify to enable ${biometricType}`);
      if (ok) {
        await saveTransferPin(enteredPin);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setPasswordFreeEnabled(true);
        await settingsService.setPasswordFreeLoginEnabled(true);
        await setBiometricEnabledFlag(true);

        if (user?.id) {
          await supabase.from("profiles").update({ biometric_enabled: true }).eq("id", user.id);
          await refreshProfile();
        }

        toast.success(`${biometricType} Enabled`, `${biometricType} is active for login and transfer authorization.`);
        bioPinSheetRef.current?.dismiss();
      } else {
        setPasswordFreeEnabled(false);
        toast.info("Cancelled", `${biometricType} setup was not completed.`);
      }
    } catch (err: any) {
      console.error("[EXPO LOG] Biometric enable error:", err);
      toast.error("Setup Error", err?.message || "Could not enable biometrics.");
    } finally {
      setIsEnablingBio(false);
    }
  };

  const resetPinForm = () => {
    setCurrentPinValue("");
    setNewPinValue("");
    setConfirmPinValue("");
  };

  const handleSaveNewPin = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (profile?.pin_hash && !verifyPin(currentPinValue, profile.pin_hash)) {
      toast.error("Invalid Current PIN", "The current PIN you entered is incorrect.");
      return;
    }
    if (newPinValue.length < 6) {
      toast.warning("Incomplete PIN", "Please enter all 6 digits for the new PIN.");
      return;
    }
    if (newPinValue !== confirmPinValue) {
      toast.error("PIN Mismatch", "The new PIN and confirmation PIN do not match.");
      return;
    }

    setIsSubmittingPin(true);
    const { error } = await updatePin(newPinValue);
    setIsSubmittingPin(false);

    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error("Failed to Reset PIN", error.message || "Could not update PIN.");
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("PIN Updated", "Your transaction PIN has been changed successfully.");
      resetPinForm();
      pinSheetRef.current?.dismiss();
    }
  };

  const handleSaveNewPassword = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!newPassword || newPassword.length < 6) {
      toast.warning("Weak Password", "Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Password Mismatch", "New password and confirmation do not match.");
      return;
    }

    setIsSubmittingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setIsSubmittingPassword(false);

    if (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error("Password Reset Failed", error.message || "Could not update password.");
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Password Updated", "Your password has been changed successfully.");
      setNewPassword("");
      setConfirmPassword("");
      passwordSheetRef.current?.dismiss();
    }
  };

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
    ),
    [],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={resolvedTheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />

      {/* Navigation Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Settings</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}>
        {/* SECTION: SECURITY */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Security & Credentials</Text>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Pressable
            style={({ pressed }) => [
              styles.row,
              { borderBottomColor: colors.border },
              pressed && { opacity: 0.7 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              resetPinForm();
              pinSheetRef.current?.present();
            }}
            android_ripple={{ color: colors.primaryMuted }}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="keypad-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Reset Transaction PIN</Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>Change your 6-digit transfer PIN</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setNewPassword("");
              setConfirmPassword("");
              passwordSheetRef.current?.present();
            }}
            android_ripple={{ color: colors.primaryMuted }}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Reset Password</Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>Update your account sign-in password</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* SECTION: BIOMETRIC LOGIN */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Biometric Security</Text>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}>
              <BiometricIcon type={biometricType} size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Use {biometricType}</Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                {biometricSupported
                  ? `Authorize payments and log in faster using ${biometricType}`
                  : `Not supported or enrolled on this device`}
              </Text>
            </View>
            <Switch
              value={passwordFreeEnabled && biometricSupported}
              onValueChange={handleTogglePasswordFree}
              disabled={!biometricSupported}
              trackColor={{ false: colors.borderMedium, true: colors.primary }}
              thumbColor={colors.white}
              ios_backgroundColor={colors.borderMedium}
            />
          </View>
        </View>

        {/* SECTION: APPEARANCE */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Appearance & Theme</Text>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <View style={styles.themePickerRow}>
            {(["system", "light", "dark"] as AppTheme[]).map((t) => {
              const active = theme === t;
              const iconName =
                t === "system"
                  ? "hardware-chip-outline"
                  : t === "light"
                  ? "sunny-outline"
                  : "moon-outline";
              const label = t === "system" ? "System" : t === "light" ? "Light" : "Dark";

              return (
                <Pressable
                  key={t}
                  style={[
                    styles.themeOption,
                    { backgroundColor: colors.bgInput, borderColor: colors.border },
                    active && { backgroundColor: colors.primary, borderColor: colors.primary },
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTheme(t);
                  }}
                >
                  <Ionicons
                    name={iconName as any}
                    size={18}
                    color={active ? colors.white : colors.textSecondary}
                  />
                  <Text style={[styles.themeOptionText, { color: active ? colors.white : colors.textPrimary }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* SECTION: HELP & APP GUIDES */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>Help & Feature Guides</Text>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Pressable
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openTour(0);
            }}
            android_ripple={{ color: colors.primaryMuted }}
          >
            <View style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Replay App Feature Tour</Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                Walk through account copy, conversational transfers, voice, and camera OCR
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </ScrollView>

      {/* ─── RESET PIN BOTTOM SHEET ─────────────────────────────────────────── */}
      <BottomSheetModal
        ref={pinSheetRef}
        snapPoints={pinSnapPoints}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.bgCard }}
        handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
        enablePanDownToClose
      >
        <BottomSheetView style={[styles.sheetContent, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Reset Transaction PIN</Text>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {profile?.pin_hash && (
              <View style={styles.pinSection}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Enter Current PIN</Text>
                <PinInput value={currentPinValue} onChange={setCurrentPinValue} autoFocus />
              </View>
            )}

            <View style={styles.pinSection}>
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Enter New 6-Digit PIN</Text>
              <PinInput value={newPinValue} onChange={setNewPinValue} autoFocus={!profile?.pin_hash} />
            </View>

            <View style={styles.pinSection}>
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Confirm New PIN</Text>
              <PinInput value={confirmPinValue} onChange={setConfirmPinValue} />
            </View>

            <Pressable
              style={[styles.sheetSubmitBtn, { backgroundColor: colors.primary }]}
              onPress={handleSaveNewPin}
              disabled={isSubmittingPin}
              android_ripple={{ color: colors.primaryLight }}
            >
              {isSubmittingPin ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={[styles.sheetSubmitText, { color: colors.white }]}>Save New PIN</Text>
              )}
            </Pressable>
          </ScrollView>
        </BottomSheetView>
      </BottomSheetModal>

      {/* ─── RESET PASSWORD BOTTOM SHEET ──────────────────────────────────── */}
      <BottomSheetModal
        ref={passwordSheetRef}
        snapPoints={passwordSnapPoints}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.bgCard }}
        handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
        enablePanDownToClose
      >
        <BottomSheetView style={[styles.sheetContent, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Change Password</Text>

          <View style={styles.fieldWrap}>
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>New Password</Text>
            <View style={[styles.textInputWrap, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
              <TextInput
                style={[styles.textInput, { color: colors.textPrimary }]}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPwText}
                textContentType="newPassword"
                autoComplete="new-password"
                returnKeyType="next"
                onSubmitEditing={() => confirmPwRef.current?.focus()}
              />
              <Pressable onPress={() => setShowPwText(!showPwText)}>
                <Ionicons
                  name={showPwText ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.textMuted}
                />
              </Pressable>
            </View>
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Confirm New Password</Text>
            <View style={[styles.textInputWrap, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
              <TextInput
                ref={confirmPwRef}
                style={[styles.textInput, { color: colors.textPrimary }]}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPwText}
                returnKeyType="done"
                onSubmitEditing={handleSaveNewPassword}
              />
            </View>
          </View>

          <Pressable
            style={[styles.sheetSubmitBtn, { backgroundColor: colors.primary }]}
            onPress={handleSaveNewPassword}
            disabled={isSubmittingPassword}
            android_ripple={{ color: colors.primaryLight }}
          >
            {isSubmittingPassword ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={[styles.sheetSubmitText, { color: colors.white }]}>Update Password</Text>
            )}
          </Pressable>
        </BottomSheetView>
      </BottomSheetModal>

      {/* ─── BIOMETRIC PIN ENTRY BOTTOM SHEET ─────────────────────────────── */}
      <BottomSheetModal
        ref={bioPinSheetRef}
        snapPoints={bioPinSnapPoints}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.bgCard }}
        handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
        enablePanDownToClose
      >
        <BottomSheetView style={[styles.sheetContent, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
            {profile?.pin_hash ? 'Enter Transaction PIN' : 'Create Transaction PIN'}
          </Text>
          <Text style={[styles.bioPinDesc, { color: colors.textSecondary }]}>
            {profile?.pin_hash
              ? `Enter your 6-digit PIN to securely link it with ${biometricType}.`
              : `Create a 6-digit transaction PIN. This will be used for transfers and linked with ${biometricType}.`}
          </Text>

          <View style={styles.pinSection}>
            <PinInput
              value={bioPinValue}
              onChange={setBioPinValue}
              onComplete={handleBiometricPinComplete}
              error={bioPinError}
              autoFocus
              editable={!isEnablingBio}
            />
          </View>

          {isEnablingBio && (
            <View style={styles.bioLoadingBox}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.bioLoadingText, { color: colors.textSecondary }]}>
                Verifying PIN...
              </Text>
            </View>
          )}
        </BottomSheetView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  scrollContent: {
    padding: 20,
    gap: 12,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "transparent",
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  themePickerRow: {
    flexDirection: "row",
    padding: 12,
    gap: 10,
  },
  themeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  themeOptionText: {
    fontSize: 14,
    fontWeight: "700",
  },

  // Bottom Sheet
  sheetContent: {
    paddingHorizontal: 24,
    paddingTop: 4,
    gap: 16,
    flex: 1,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 4,
  },
  pinSection: { gap: 12, marginBottom: 20 },
  inputLabel: { fontSize: 13, fontWeight: "700" },
  fieldWrap: { gap: 6, marginBottom: 12 },
  textInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  textInput: { flex: 1, fontSize: 15, fontWeight: "500" },
  sheetSubmitBtn: {
    height: 52,
    borderRadius: 100,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  sheetSubmitText: { fontSize: 16, fontWeight: "800" },
  bioPinDesc: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  bioLoadingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
  },
  bioLoadingText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
