import { useAuth } from "@/lib/auth-context";
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
  clearBiometricCredentials,
  isBiometricLoginEnabled,
  setBiometricEnabledFlag,
} from "@/lib/biometrics";
import { AppTheme, SettingsService } from "@/lib/services/settings-service";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme-context";
import { useToast } from "@/lib/toast-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { BiometricIcon } from "@/components/ui/biometric-icon";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, updatePin, refreshProfile } = useAuth();
  const { theme, colors, setTheme } = useTheme();
  const toast = useToast();

  const [settingsService] = useState(() => new SettingsService());
  const [passwordFreeEnabled, setPasswordFreeEnabled] = useState(false);
  const [biometricType, setBiometricType] = useState("Biometrics");
  const [biometricSupported, setBiometricSupported] = useState(false);

  // Modals
  const [showPinModal, setShowPinModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // PIN Reset states
  const [currentPin, setCurrentPin] = useState(["", "", "", "", "", ""]);
  const [newPin, setNewPin] = useState(["", "", "", "", "", ""]);
  const [confirmPin, setConfirmPin] = useState(["", "", "", "", "", ""]);
  const [isSubmittingPin, setIsSubmittingPin] = useState(false);

  // Password Reset states
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwText, setShowPwText] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      const enabledSettings =
        await settingsService.isPasswordFreeLoginEnabled();
      const enabledSecureStore = await isBiometricLoginEnabled();
      setPasswordFreeEnabled(
        enabledSettings || enabledSecureStore || !!profile?.biometric_enabled,
      );

      const { supported, enrolled, type } = await checkBiometricSupport();

      console.log("checking...",{ supported, enrolled, type });
      setBiometricType(type);
      setBiometricSupported(supported && enrolled);
    }
    loadSettings();
  }, [settingsService, profile?.biometric_enabled]);

  // Handle Biometric Switch Toggle
  const handleTogglePasswordFree = async (val: boolean) => {
    if (val) {
      if (!biometricSupported) {
        toast.warning(
          "Biometrics Unavailable",
          `Your device does not have ${biometricType} enabled or supported.`,
        );
        return;
      }

      const ok = await authenticateWithBiometrics(
        `Verify to enable ${biometricType}`,
      );
      if (ok) {
        setPasswordFreeEnabled(true);
        await settingsService.setPasswordFreeLoginEnabled(true);
        await setBiometricEnabledFlag(true);

        if (user?.id) {
          await supabase
            .from("profiles")
            .update({ biometric_enabled: true })
            .eq("id", user.id);
          await refreshProfile();
        }

        toast.success(
          `${biometricType} Enabled`,
          `${biometricType} is active for login and transfer authorization.`,
        );
      } else {
        setPasswordFreeEnabled(false);
      }
    } else {
      const ok = await authenticateWithBiometrics(
        `Verify identity to disable ${biometricType}`,
        true
      );
      if (ok) {
        setPasswordFreeEnabled(false);
        await settingsService.setPasswordFreeLoginEnabled(false);
        await clearBiometricCredentials();

        if (user?.id) {
          await supabase
            .from("profiles")
            .update({ biometric_enabled: false })
            .eq("id", user.id);
          await refreshProfile();
        }

        toast.info(
          "Disabled",
          `${biometricType} authorization has been disabled.`,
        );
      } else {
        setPasswordFreeEnabled(true);
        toast.error(
          "Verification Failed",
          `Could not disable ${biometricType} without successful verification.`
        );
      }
    }
  };

  // Reset PIN submission
  const handleSaveNewPin = async () => {
    const currentPinStr = currentPin.join("");
    const newPinStr = newPin.join("");
    const confirmPinStr = confirmPin.join("");

    if (profile?.pin_hash && currentPinStr !== profile.pin_hash) {
      toast.error(
        "Invalid Current PIN",
        "The current PIN you entered is incorrect.",
      );
      return;
    }

    if (newPinStr.length < 6) {
      toast.warning(
        "Incomplete PIN",
        "Please enter all 6 digits for the new PIN.",
      );
      return;
    }

    if (newPinStr !== confirmPinStr) {
      toast.error(
        "PIN Mismatch",
        "The new PIN and confirmation PIN do not match.",
      );
      return;
    }

    setIsSubmittingPin(true);
    const { error } = await updatePin(newPinStr);
    setIsSubmittingPin(false);

    if (error) {
      toast.error(
        "Failed to Reset PIN",
        error.message || "Could not update PIN.",
      );
    } else {
      toast.success(
        "PIN Updated",
        "Your transaction PIN has been changed successfully.",
      );
      resetPinForm();
      setShowPinModal(false);
    }
  };

  const resetPinForm = () => {
    setCurrentPin(["", "", "", "", "", ""]);
    setNewPin(["", "", "", "", "", ""]);
    setConfirmPin(["", "", "", "", "", ""]);
  };

  // Reset Password submission
  const handleSaveNewPassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      toast.warning(
        "Weak Password",
        "Password must be at least 6 characters long.",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error(
        "Password Mismatch",
        "New password and confirmation do not match.",
      );
      return;
    }

    setIsSubmittingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setIsSubmittingPassword(false);

    if (error) {
      toast.error(
        "Password Reset Failed",
        error.message || "Could not update password.",
      );
    } else {
      toast.success(
        "Password Updated",
        "Your password has been changed successfully.",
      );
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordModal(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.bg, paddingTop: insets.top },
      ]}
    >
      <StatusBar
        barStyle={theme === "dark" ? "light-content" : "dark-content"}
        backgroundColor={colors.bg}
      />

      {/* Navigation Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
          Settings
        </Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 40 },
        ]}
      >
        {/* SECTION: SECURITY */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
          Security & Credentials
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
          ]}
        >
          {/* Reset PIN */}
          <TouchableOpacity
            style={[styles.row, { borderBottomColor: colors.border }]}
            onPress={() => {
              resetPinForm();
              setShowPinModal(true);
            }}
            activeOpacity={0.7}
          >
            <View
              style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}
            >
              <Ionicons
                name="keypad-outline"
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                Reset Transaction PIN
              </Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                Change your 6-digit transfer PIN
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>

          {/* Reset Password */}
          <TouchableOpacity
            style={styles.row}
            onPress={() => {
              setNewPassword("");
              setConfirmPassword("");
              setShowPasswordModal(true);
            }}
            activeOpacity={0.7}
          >
            <View
              style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                Reset Password
              </Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                Update your account sign-in password
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>

        {/* SECTION: BIOMETRIC LOGIN */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
          Biometric Security
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
          ]}
        >
          <View style={styles.row}>
            <View
              style={[styles.rowIcon, { backgroundColor: colors.primaryMuted }]}
            >
              <BiometricIcon type={biometricType} size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                Use {biometricType}
              </Text>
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
            />
          </View>
        </View>

        {/* SECTION: APPEARANCE */}
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
          Appearance & Theme
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgCard, borderColor: colors.border },
          ]}
        >
          <View style={styles.themePickerRow}>
            {(["light", "dark"] as AppTheme[]).map((t) => {
              const active = theme === t;
              return (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.themeOption,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                    active && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                  onPress={() => setTheme(t)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={t === "light" ? "sunny-outline" : "moon-outline"}
                    size={20}
                    color={active ? colors.white : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: active ? colors.white : colors.textPrimary },
                    ]}
                  >
                    {t === "light" ? "Light Mode" : "Dark Mode"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* ─── RESET PIN MODAL ─────────────────────────────────────────────────── */}
      <Modal
        visible={showPinModal}
        animationType="slide"
        transparent
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.modalWrap}
          >
            <View
              style={[styles.modalCard, { backgroundColor: colors.bgCard }]}
            >
              <View style={styles.modalHeaderRow}>
                <Text
                  style={[styles.modalTitle, { color: colors.textPrimary }]}
                >
                  Reset Transaction PIN
                </Text>
                <TouchableOpacity
                  onPress={() => setShowPinModal(false)}
                  style={styles.closeBtn}
                >
                  <Ionicons
                    name="close"
                    size={20}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                {profile?.pin_hash && (
                  <View style={styles.pinSection}>
                    <Text
                      style={[styles.inputLabel, { color: colors.textPrimary }]}
                    >
                      Enter Current PIN
                    </Text>
                    <View style={styles.pinBoxesRow}>
                      {currentPin.map((d, i) => (
                        <TextInput
                          key={i}
                          style={[
                            styles.smallPinBox,
                            {
                              backgroundColor: colors.bgInput,
                              borderColor: colors.border,
                              color: colors.textPrimary,
                            },
                            d
                              ? {
                                  borderColor: colors.primary,
                                  backgroundColor: colors.primarySurface,
                                }
                              : null,
                          ]}
                          value={d}
                          onChangeText={(v) => {
                            const p = [...currentPin];
                            p[i] = v;
                            setCurrentPin(p);
                          }}
                          keyboardType="number-pad"
                          maxLength={1}
                          secureTextEntry
                        />
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.pinSection}>
                  <Text
                    style={[styles.inputLabel, { color: colors.textPrimary }]}
                  >
                    Enter New 6-Digit PIN
                  </Text>
                  <View style={styles.pinBoxesRow}>
                    {newPin.map((d, i) => (
                      <TextInput
                        key={i}
                        style={[
                          styles.smallPinBox,
                          {
                            backgroundColor: colors.bgInput,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                          d
                            ? {
                                borderColor: colors.primary,
                                backgroundColor: colors.primarySurface,
                              }
                            : null,
                        ]}
                        value={d}
                        onChangeText={(v) => {
                          const p = [...newPin];
                          p[i] = v;
                          setNewPin(p);
                        }}
                        keyboardType="number-pad"
                        maxLength={1}
                        secureTextEntry
                      />
                    ))}
                  </View>
                </View>

                <View style={styles.pinSection}>
                  <Text
                    style={[styles.inputLabel, { color: colors.textPrimary }]}
                  >
                    Confirm New PIN
                  </Text>
                  <View style={styles.pinBoxesRow}>
                    {confirmPin.map((d, i) => (
                      <TextInput
                        key={i}
                        style={[
                          styles.smallPinBox,
                          {
                            backgroundColor: colors.bgInput,
                            borderColor: colors.border,
                            color: colors.textPrimary,
                          },
                          d
                            ? {
                                borderColor: colors.primary,
                                backgroundColor: colors.primarySurface,
                              }
                            : null,
                        ]}
                        value={d}
                        onChangeText={(v) => {
                          const p = [...confirmPin];
                          p[i] = v;
                          setConfirmPin(p);
                        }}
                        keyboardType="number-pad"
                        maxLength={1}
                        secureTextEntry
                      />
                    ))}
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.modalSubmitBtn,
                    { backgroundColor: colors.primary },
                  ]}
                  onPress={handleSaveNewPin}
                  disabled={isSubmittingPin}
                >
                  {isSubmittingPin ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text
                      style={[styles.modalSubmitText, { color: colors.white }]}
                    >
                      Save New PIN
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* ─── RESET PASSWORD MODAL ─────────────────────────────────────────────── */}
      <Modal
        visible={showPasswordModal}
        animationType="slide"
        transparent
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.modalWrap}
          >
            <View
              style={[styles.modalCard, { backgroundColor: colors.bgCard }]}
            >
              <View style={styles.modalHeaderRow}>
                <Text
                  style={[styles.modalTitle, { color: colors.textPrimary }]}
                >
                  Change Password
                </Text>
                <TouchableOpacity
                  onPress={() => setShowPasswordModal(false)}
                  style={styles.closeBtn}
                >
                  <Ionicons
                    name="close"
                    size={20}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.fieldWrap}>
                <Text
                  style={[styles.inputLabel, { color: colors.textPrimary }]}
                >
                  New Password
                </Text>
                <View
                  style={[
                    styles.textInputWrap,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.textInput, { color: colors.textPrimary }]}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="••••••••"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showPwText}
                  />
                  <TouchableOpacity onPress={() => setShowPwText(!showPwText)}>
                    <Ionicons
                      name={showPwText ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text
                  style={[styles.inputLabel, { color: colors.textPrimary }]}
                >
                  Confirm New Password
                </Text>
                <View
                  style={[
                    styles.textInputWrap,
                    {
                      backgroundColor: colors.bgInput,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.textInput, { color: colors.textPrimary }]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="••••••••"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showPwText}
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.modalSubmitBtn,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleSaveNewPassword}
                disabled={isSubmittingPassword}
              >
                {isSubmittingPassword ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text
                    style={[styles.modalSubmitText, { color: colors.white }]}
                  >
                    Update Password
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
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

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  modalWrap: { width: "100%", maxWidth: 420 },
  modalCard: {
    borderRadius: 24,
    padding: 20,
    gap: 16,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  modalTitle: { fontSize: 18, fontWeight: "800" },
  closeBtn: { padding: 4 },
  pinSection: { gap: 8, marginBottom: 16 },
  inputLabel: { fontSize: 13, fontWeight: "700" },
  pinBoxesRow: { flexDirection: "row", gap: 6 },
  smallPinBox: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
  },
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
  modalSubmitBtn: {
    height: 52,
    borderRadius: 100,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  modalSubmitText: { fontSize: 16, fontWeight: "800" },
});
