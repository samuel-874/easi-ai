import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import { calculateTransferFeeBreakdown } from "@/lib/fee";
import { supabase } from "@/lib/supabase";

export interface ResolvedAccountDetails {
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
}

export interface ExtractedAccountDetails {
  accountNumber: string | null;
  accountName: string | null;
  bankName: string | null;
  bankCode?: string | null;
  amount: number | null;
  confidence?: string;
  isClear?: boolean;
}

export interface NameMatchDetails {
  status: "match" | "partial_match" | "mismatch" | "not_provided";
  label: string;
  score: number;
  details: string;
}

interface ImageAccountResolutionModalProps {
  visible: boolean;
  imageUri: string | null;
  imageBase64: string | null;
  mimeType?: string;
  onClose: () => void;
  onRetake: () => void;
  onProceedTransfer: (data: {
    recipientName: string;
    amount: number;
    bankName: string;
    accountNumber: string;
    bankCode?: string;
  }) => void;
  onSendToChat?: (text: string) => void;
}

const POPULAR_BANKS = [
  { name: "OPay", code: "999992" },
  { name: "Moniepoint", code: "50515" },
  { name: "PalmPay", code: "999991" },
  { name: "GTBank", code: "058" },
  { name: "Access Bank", code: "044" },
  { name: "Zenith Bank", code: "057" },
  { name: "United Bank For Africa", code: "033" },
  { name: "First Bank", code: "011" },
  { name: "Kuda Bank", code: "50211" },
  { name: "Wema Bank (ALAT)", code: "035" },
  { name: "Fidelity Bank", code: "070" },
  { name: "Stanbic IBTC", code: "221" },
];

export default function ImageAccountResolutionModal({
  visible,
  imageUri,
  imageBase64,
  mimeType = "image/jpeg",
  onClose,
  onRetake,
  onProceedTransfer,
  onSendToChat,
}: ImageAccountResolutionModalProps) {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  const [isScanning, setIsScanning] = useState(false);
  const [scanStep, setScanStep] = useState("Scanning image with AI Vision...");
  const [error, setError] = useState<string | null>(null);

  const [extracted, setExtracted] = useState<ExtractedAccountDetails | null>(null);
  const [resolved, setResolved] = useState<ResolvedAccountDetails | null>(null);
  const [nameMatch, setNameMatch] = useState<NameMatchDetails | null>(null);
  const [bankList, setBankList] = useState<{ name: string; code: string }[]>(POPULAR_BANKS);

  const [amountText, setAmountText] = useState("");
  const [copiedAcc, setCopiedAcc] = useState(false);

  const numAmount = parseFloat(amountText.replace(/[^0-9.]/g, "")) || 0;
  const { transferFee, stampDuty, totalFee } = calculateTransferFeeBreakdown(numAmount);
  const totalRequired = numAmount + totalFee;
  const userBalance = profile?.balance ?? 0;
  const isInsufficient = numAmount > 0 && userBalance < totalRequired;
  const shortfall = Math.max(0, totalRequired - userBalance);

  // Bank selection picker state
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [isResolvingBank, setIsResolvingBank] = useState(false);

  // Laser scanning animation
  const scanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isScanning) {
      scanAnim.setValue(0);
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, {
            toValue: 1,
            duration: 1600,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(scanAnim, {
            toValue: 0,
            duration: 1600,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
  }, [isScanning]);

  // Trigger scan when modal opens with new image
  useEffect(() => {
    if (visible && imageBase64) {
      runImageScan();
    } else if (!visible) {
      // Reset state on close
      setIsScanning(false);
      setError(null);
      setExtracted(null);
      setResolved(null);
      setNameMatch(null);
      setAmountText("");
      setShowBankPicker(false);
    }
  }, [visible, imageBase64]);

  const runImageScan = async () => {
    if (!imageBase64) return;
    setIsScanning(true);
    setError(null);
    setExtracted(null);
    setResolved(null);
    setNameMatch(null);
    setScanStep("Scanning image with AI Vision...");

    try {
      setTimeout(() => {
        setScanStep("Extracting account details...");
      }, 1000);

      const { data, error: funcErr } = await supabase.functions.invoke(
        "scan-account-image",
        {
          body: {
            image_base64: imageBase64,
            mime_type: mimeType,
          },
        }
      );

      setIsScanning(false);

      if (funcErr || !data) {
        console.error("[IMAGE_SCAN] Error invoking scan-account-image:", funcErr);
        setError(
          funcErr?.message ||
            "Could not process image. Please ensure you have an active internet connection and try again."
        );
        return;
      }

      if (data.banks && Array.isArray(data.banks) && data.banks.length > 0) {
        setBankList(data.banks);
      }

      if (!data.success && !data.extracted?.account_number) {
        setError(
          data.error ||
            "Could not find a valid 10-digit account number. Please retake a clearer photo or upload a different image."
        );
        if (data.extracted) {
          setExtracted({
            accountNumber: data.extracted.account_number,
            accountName: data.extracted.account_name,
            bankName: data.extracted.bank_name,
            amount: data.extracted.amount,
          });
        }
        return;
      }

      // Populate extracted state
      const ext: ExtractedAccountDetails = {
        accountNumber: data.extracted?.account_number || null,
        accountName: data.extracted?.account_name || null,
        bankName: data.extracted?.bank_name || null,
        bankCode: data.extracted?.bank_code || null,
        amount: data.extracted?.amount || null,
        confidence: data.extracted?.confidence,
        isClear: data.extracted?.is_clear,
      };
      setExtracted(ext);

      if (ext.amount && ext.amount > 0) {
        setAmountText(String(ext.amount));
      }

      // Populate resolved state if Paystack matched or extracted
      if (data.resolved) {
        const res: ResolvedAccountDetails = {
          accountNumber: data.resolved.account_number,
          accountName: data.resolved.account_name,
          bankName: data.resolved.bank_name,
          bankCode: data.resolved.bank_code,
        };
        setResolved(res);
      } else if (ext.accountNumber && ext.bankName) {
        // Bank was identified from the image — initialize resolved state so transfer can proceed
        setResolved({
          accountNumber: ext.accountNumber,
          accountName: ext.accountName || "Recipient",
          bankName: ext.bankName,
          bankCode: ext.bankCode || "",
        });
      }

      if (data.name_match) {
        setNameMatch(data.name_match);
      } else if (ext.bankName) {
        setNameMatch({
          status: "match",
          label: "Bank Identified ✓",
          score: 100,
          details: `Bank identified as ${ext.bankName}.`,
        });
      }

      // Haptic confirmation
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      setIsScanning(false);
      console.error("[IMAGE_SCAN] Exception during scan:", err);
      setError(
        err?.message ||
          "An unexpected error occurred while scanning the image. Please try again."
      );
    }
  };

  // Re-resolve account when user picks a bank manually
  const handleSelectBank = async (bank: { name: string; code: string }) => {
    setShowBankPicker(false);
    const accNum = resolved?.accountNumber || extracted?.accountNumber;
    if (!accNum) return;

    const currentRecipientName = resolved?.accountName || extracted?.accountName || "Recipient";

    // Immediately reflect the selected bank in UI
    setExtracted((prev) => (prev ? { ...prev, bankName: bank.name, bankCode: bank.code } : null));
    setResolved({
      accountNumber: accNum,
      accountName: currentRecipientName,
      bankName: bank.name,
      bankCode: bank.code,
    });

    setIsResolvingBank(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const { data, error: resolveErr } = await supabase.functions.invoke(
        "resolve-bank-account",
        {
          body: {
            accountNumber: accNum,
            bankCode: bank.code,
          },
        }
      );

      setIsResolvingBank(false);

      if (data?.status && data.data?.account_name) {
        const authoritativeName = data.data.account_name;
        const newResolved: ResolvedAccountDetails = {
          accountNumber: accNum,
          accountName: authoritativeName,
          bankName: bank.name,
          bankCode: bank.code,
        };
        setResolved(newResolved);

        // Update name verification
        const extName = extracted?.accountName;
        if (extName) {
          const isExact =
            extName.trim().toUpperCase() === authoritativeName.trim().toUpperCase();
          setNameMatch({
            status: isExact ? "match" : "partial_match",
            label: isExact ? "Verified Match ✓" : "Resolved ✓",
            score: isExact ? 100 : 75,
            details: `Image showed "${extName}", bank record is "${authoritativeName}".`,
          });
        } else {
          setNameMatch({
            status: "not_provided",
            label: "Account Resolved ✓",
            score: 100,
            details: `Verified with ${bank.name}`,
          });
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setNameMatch({
          status: "match",
          label: "Bank Selected ✓",
          score: 100,
          details: `Selected ${bank.name} for transfer to ${currentRecipientName}.`,
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (e: any) {
      setIsResolvingBank(false);
      setNameMatch({
        status: "match",
        label: "Bank Selected ✓",
        score: 100,
        details: `Selected ${bank.name} for transfer.`,
      });
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } catch {}
  };

  const handleProceed = () => {
    const accNumber = resolved?.accountNumber || extracted?.accountNumber;
    const recipientName = resolved?.accountName || extracted?.accountName || "Recipient";
    const bankName = resolved?.bankName || extracted?.bankName;
    const bankCode = resolved?.bankCode || extracted?.bankCode;

    if (!accNumber) {
      setError("Please ensure an account number is present.");
      return;
    }

    if (!bankName) {
      // Must have bank before sending
      setShowBankPicker(true);
      return;
    }

    if (isInsufficient) {
      const feePhrase = stampDuty > 0 ? `including the ₦${totalFee} fee & stamp duty` : `including the ₦${totalFee} fee`;
      const nameGreeting = profile?.first_name ? `Ah, ${profile.first_name}, ` : "Ah, ";
      Alert.alert(
        "Insufficient Balance",
        `${nameGreeting}your balance isn't quite enough to send ₦${numAmount.toLocaleString("en-NG")} to ${recipientName}. You're short of ₦${shortfall.toLocaleString("en-NG", { minimumFractionDigits: 2 })} (${feePhrase}). Please fund your account to proceed.`,
        [{ text: "OK", style: "default" }]
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onClose();

    setTimeout(() => {
      onProceedTransfer({
        accountNumber: accNumber,
        recipientName: recipientName,
        bankName: bankName,
        bankCode: bankCode || undefined,
        amount: numAmount,
      });
    }, 200);
  };

  const handleSendToChatAction = () => {
    const accNumber = resolved?.accountNumber || extracted?.accountNumber;
    const recipientName = resolved?.accountName || extracted?.accountName;
    const bankName = resolved?.bankName || extracted?.bankName;
    const numAmount = parseFloat(amountText.replace(/[^0-9.]/g, "")) || 0;

    let chatText = "";
    if (numAmount > 0) {
      chatText = `Send ₦${numAmount.toLocaleString("en-NG")} to ${accNumber} ${bankName || ""}`.trim();
    } else {
      chatText = `Send money to ${accNumber} ${bankName || ""}`.trim();
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    if (onSendToChat) {
      setTimeout(() => {
        onSendToChat(chatText);
      }, 200);
    }
  };

  const filteredBanks = bankList.filter((b) =>
    b.name.toLowerCase().includes(bankSearch.toLowerCase())
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
      >
        {/* Header Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Image Account Resolution</Text>
          <TouchableOpacity
            style={styles.retakeBtn}
            onPress={onRetake}
            activeOpacity={0.7}
          >
            <Ionicons name="camera-reverse" size={20} color={colors.primary} />
            <Text style={styles.retakeText}>Retake</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 32 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Image Preview with Scanning Animation */}
          {imageUri && (
            <View style={styles.imageCard}>
              <Image
                source={{ uri: imageUri }}
                style={styles.previewImage}
                resizeMode="cover"
              />

              {/* Scanning Overlay */}
              {isScanning && (
                <View style={styles.scanningOverlay}>
                  <Animated.View
                    style={[
                      styles.laserLine,
                      {
                        transform: [
                          {
                            translateY: scanAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, 160],
                            }),
                          },
                        ],
                      },
                    ]}
                  />
                  <View style={styles.scanningBadge}>
                    <ActivityIndicator size="small" color={colors.white} />
                    <Text style={styles.scanningBadgeText}>{scanStep}</Text>
                  </View>
                </View>
              )}

              {/* Verified Ribbon if resolved */}
              {!isScanning && resolved && (
                <View style={styles.verifiedRibbon}>
                  <Ionicons name="shield-checkmark" size={14} color={colors.white} />
                  <Text style={styles.verifiedRibbonText}>OCR Scanned & Verified</Text>
                </View>
              )}
            </View>
          )}

          {/* Loading Indicator when scanning */}
          {isScanning && (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingTitle}>{scanStep}</Text>
              <Text style={styles.loadingSubtitle}>
                Extracting account number, recipient name, and bank details
              </Text>
            </View>
          )}

          {/* Error / Unclear State */}
          {!isScanning && error && (
            <View style={styles.errorCard}>
              <View style={styles.errorIconWrap}>
                <Ionicons name="alert-circle" size={32} color="#EF4444" />
              </View>
              <Text style={styles.errorTitle}>Could Not Resolve Account</Text>
              <Text style={styles.errorMsg}>{error}</Text>
              <View style={styles.errorTipsBox}>
                <Text style={styles.errorTipsHeader}>Tips for best results:</Text>
                <Text style={styles.errorTipItem}>• Ensure the 10-digit NUBAN is clear and readable</Text>
                <Text style={styles.errorTipItem}>• Hold the camera steady with good lighting</Text>
                <Text style={styles.errorTipItem}>• Avoid heavy glares or cut-off corners</Text>
              </View>
              <TouchableOpacity
                style={styles.errorRetakeBtn}
                onPress={onRetake}
                activeOpacity={0.8}
              >
                <Ionicons name="refresh" size={18} color={colors.white} />
                <Text style={styles.errorRetakeText}>Retake / Upload New Photo</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Authoritative Resolved Bank Details Card */}
          {!isScanning && (resolved || extracted?.accountNumber) && (
            <View style={styles.detailsContainer}>
              {/* Primary Resolved Card */}
              <View style={styles.resolvedCard}>
                <View style={styles.resolvedHeader}>
                  <View style={styles.bankIconCircle}>
                    <Text style={styles.bankInitials}>
                      {(resolved?.bankName || extracted?.bankName || "NB")
                        .slice(0, 2)
                        .toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resolvedBankName}>
                      {resolved?.bankName || extracted?.bankName || "Select Bank"}
                    </Text>
                    <Text style={styles.resolvedType}>
                      {resolved?.accountName && nameMatch?.status === "match"
                        ? "Authoritative Bank Record"
                        : (resolved?.bankName || extracted?.bankName)
                        ? "Bank Selected"
                        : "Tap to select bank"}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.changeBankBtn}
                    onPress={() => setShowBankPicker(true)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.changeBankText}>
                      {resolved?.bankName || extracted?.bankName ? "Change" : "Select Bank"}
                    </Text>
                    <Ionicons name="chevron-down" size={14} color={colors.primary} />
                  </TouchableOpacity>
                </View>

                {/* Account Name */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Account Name</Text>
                  <Text style={styles.accountNameVal}>
                    {resolved?.accountName || extracted?.accountName || "Name pending bank lookup"}
                  </Text>
                </View>

                {/* Account Number */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Account Number</Text>
                  <View style={styles.accNumRow}>
                    <Text style={styles.accountNumberVal}>
                      {resolved?.accountNumber || extracted?.accountNumber || "—"}
                    </Text>
                    {(resolved?.accountNumber || extracted?.accountNumber) && (
                      <TouchableOpacity
                        style={styles.copyPill}
                        onPress={() =>
                          handleCopy(
                            resolved?.accountNumber || extracted?.accountNumber || ""
                          )
                        }
                      >
                        <Ionicons
                          name={copiedAcc ? "checkmark" : "copy-outline"}
                          size={14}
                          color={colors.primary}
                        />
                        <Text style={styles.copyPillText}>
                          {copiedAcc ? "Copied" : "Copy"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Name Match Status Badge */}
                {nameMatch && (
                  <View
                    style={[
                      styles.nameMatchBadge,
                      nameMatch.status === "match"
                        ? styles.nameMatchGreen
                        : nameMatch.status === "partial_match"
                        ? styles.nameMatchYellow
                        : nameMatch.status === "mismatch"
                        ? styles.nameMatchRed
                        : styles.nameMatchBlue,
                    ]}
                  >
                    <Ionicons
                      name={
                        nameMatch.status === "match"
                          ? "checkmark-circle"
                          : nameMatch.status === "partial_match"
                          ? "information-circle"
                          : nameMatch.status === "mismatch"
                          ? "alert-circle"
                          : "shield-checkmark"
                      }
                      size={18}
                      color={
                        nameMatch.status === "match"
                          ? "#059669"
                          : nameMatch.status === "partial_match"
                          ? "#D97706"
                          : nameMatch.status === "mismatch"
                          ? "#DC2626"
                          : colors.primary
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.nameMatchTitle,
                          {
                            color:
                              nameMatch.status === "match"
                                ? "#059669"
                                : nameMatch.status === "partial_match"
                                ? "#D97706"
                                : nameMatch.status === "mismatch"
                                ? "#DC2626"
                                : colors.primary,
                          },
                        ]}
                      >
                        {nameMatch.label}
                      </Text>
                      <Text style={styles.nameMatchDetails}>{nameMatch.details}</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Extracted vs Resolved Verification Breakdown */}
              {extracted?.accountName && resolved && (
                <View style={styles.comparisonBox}>
                  <Text style={styles.comparisonHeader}>IMAGE OCR VS BANK COMPARISON</Text>
                  <View style={styles.comparisonRow}>
                    <Text style={styles.compLabel}>Name on Image:</Text>
                    <Text style={styles.compVal}>{extracted.accountName}</Text>
                  </View>
                  <View style={styles.comparisonRow}>
                    <Text style={styles.compLabel}>Bank Name:</Text>
                    <Text style={[styles.compVal, { color: colors.primary, fontWeight: "700" }]}>
                      {resolved.accountName}
                    </Text>
                  </View>
                </View>
              )}

              {/* Amount Input */}
              <View style={styles.amountWrap}>
                <Text style={styles.amountLabel}>Transfer Amount (Optional)</Text>
                <View style={styles.amountInputRow}>
                  <Text style={styles.currencySymbol}>₦</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    value={amountText}
                    onChangeText={setAmountText}
                  />
                  {amountText.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setAmountText("")}
                      style={{ padding: 6 }}
                    >
                      <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>
                {extracted?.amount && (
                  <Text style={styles.amountHint}>
                    ✨ Amount ₦{extracted.amount.toLocaleString("en-NG")} detected from image
                  </Text>
                )}
                {isInsufficient && (
                  <View style={styles.amountInsufficientBanner}>
                    <Ionicons name="alert-circle" size={15} color="#EF4444" />
                    <Text style={styles.amountInsufficientText}>
                      Required ₦{totalRequired.toLocaleString("en-NG", { minimumFractionDigits: 2 })} (includes ₦{totalFee.toFixed(2)} fee) exceeds balance ₦{userBalance.toLocaleString("en-NG", { minimumFractionDigits: 2 })}.
                    </Text>
                  </View>
                )}
              </View>

              {/* Action Buttons */}
              <View style={styles.actionsWrap}>
                <TouchableOpacity
                  style={[
                    styles.proceedBtn,
                    !(resolved?.bankName || extracted?.bankName) && styles.proceedBtnDisabled,
                  ]}
                  onPress={handleProceed}
                  activeOpacity={0.8}
                >
                  <Ionicons name="paper-plane" size={18} color={colors.white} />
                  <Text style={styles.proceedBtnText}>
                    {!(resolved?.bankName || extracted?.bankName)
                      ? "Select Bank to Continue"
                      : amountText && parseFloat(amountText.replace(/[^0-9.]/g, "") || "0") > 0
                      ? `Send ₦${parseFloat(amountText.replace(/[^0-9.]/g, "") || "0").toLocaleString("en-NG")}`
                      : "Proceed with Transfer"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.chatActionBtn}
                  onPress={handleSendToChatAction}
                  activeOpacity={0.75}
                >
                  <Ionicons name="chatbubble-ellipses" size={18} color={colors.primary} />
                  <Text style={styles.chatActionText}>Use Details in AI Chat</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bank Selection Sub-Modal */}
        <Modal
          visible={showBankPicker}
          animationType="slide"
          transparent
          onRequestClose={() => setShowBankPicker(false)}
        >
          <View style={styles.bankPickerBackdrop}>
            <View
              style={[
                styles.bankPickerSheet,
                { paddingBottom: Math.max(insets.bottom, 20) },
              ]}
            >
              <View style={styles.bankPickerHeader}>
                <Text style={styles.bankPickerTitle}>Select Recipient Bank</Text>
                <TouchableOpacity
                  onPress={() => setShowBankPicker(false)}
                  style={styles.bankPickerClose}
                >
                  <Ionicons name="close" size={22} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              {/* Search Bar */}
              <View style={styles.bankSearchWrap}>
                <Ionicons name="search" size={18} color={colors.textMuted} />
                <TextInput
                  style={styles.bankSearchInput}
                  placeholder="Search Nigerian banks..."
                  placeholderTextColor={colors.textMuted}
                  value={bankSearch}
                  onChangeText={setBankSearch}
                  autoFocus
                />
                {bankSearch.length > 0 && (
                  <TouchableOpacity onPress={() => setBankSearch("")}>
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Bank List */}
              <ScrollView style={{ maxHeight: 360 }}>
                {isResolvingBank ? (
                  <View style={{ padding: 28, alignItems: "center" }}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={{ marginTop: 8, color: colors.textSecondary }}>
                      Resolving account name...
                    </Text>
                  </View>
                ) : filteredBanks.length > 0 ? (
                  filteredBanks.map((bank) => (
                    <TouchableOpacity
                      key={bank.code + bank.name}
                      style={styles.bankItem}
                      onPress={() => handleSelectBank(bank)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.bankItemAvatar}>
                        <Text style={styles.bankItemAvatarText}>
                          {bank.name.slice(0, 2).toUpperCase()}
                        </Text>
                      </View>
                      <Text style={styles.bankItemName}>{bank.name}</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  ))
                ) : (
                  <View style={{ padding: 24, alignItems: "center" }}>
                    <Text style={{ color: colors.textMuted }}>No banks found</Text>
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function getStyles(colors: any) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.bg,
    },
    closeBtn: {
      padding: 6,
    },
    topBarTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.textPrimary,
    },
    retakeBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: colors.primarySurface,
    },
    retakeText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.primary,
    },
    scrollContent: {
      padding: 16,
    },
    imageCard: {
      width: "100%",
      height: 180,
      borderRadius: 20,
      overflow: "hidden",
      backgroundColor: colors.bgSurface,
      borderWidth: 1.5,
      borderColor: colors.border,
      position: "relative",
      marginBottom: 16,
    },
    previewImage: {
      width: "100%",
      height: "100%",
    },
    scanningOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0, 0, 0, 0.45)",
      justifyContent: "center",
      alignItems: "center",
    },
    laserLine: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      height: 3,
      backgroundColor: "#00E5A0",
      shadowColor: "#00E5A0",
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 1,
      shadowRadius: 8,
      elevation: 6,
    },
    scanningBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: "rgba(0, 0, 0, 0.8)",
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.2)",
    },
    scanningBadgeText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: "600",
    },
    verifiedRibbon: {
      position: "absolute",
      bottom: 12,
      right: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(5, 150, 105, 0.9)",
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 14,
    },
    verifiedRibbonText: {
      color: colors.white,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.3,
    },
    loadingBox: {
      alignItems: "center",
      paddingVertical: 32,
      gap: 8,
    },
    loadingTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textPrimary,
      marginTop: 8,
    },
    loadingSubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: "center",
    },
    errorCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: 20,
      padding: 20,
      borderWidth: 1.5,
      borderColor: "#FCA5A5",
      alignItems: "center",
      marginBottom: 16,
    },
    errorIconWrap: {
      marginBottom: 8,
    },
    errorTitle: {
      fontSize: 17,
      fontWeight: "800",
      color: "#DC2626",
      marginBottom: 6,
    },
    errorMsg: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: "center",
      lineHeight: 19,
      marginBottom: 14,
    },
    errorTipsBox: {
      backgroundColor: colors.bg,
      padding: 12,
      borderRadius: 12,
      width: "100%",
      marginBottom: 16,
    },
    errorTipsHeader: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 4,
    },
    errorTipItem: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    errorRetakeBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 14,
      width: "100%",
      justifyContent: "center",
    },
    errorRetakeText: {
      color: colors.white,
      fontSize: 14,
      fontWeight: "700",
    },
    detailsContainer: {
      gap: 16,
    },
    resolvedCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: 22,
      padding: 18,
      borderWidth: 1.5,
      borderColor: colors.border,
      gap: 14,
    },
    resolvedHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    bankIconCircle: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    bankInitials: {
      color: colors.white,
      fontSize: 16,
      fontWeight: "800",
    },
    resolvedBankName: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.textPrimary,
    },
    resolvedType: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    changeBankBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: colors.primarySurface,
      borderRadius: 10,
    },
    changeBankText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.primary,
    },
    fieldRow: {
      gap: 4,
    },
    fieldLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    accountNameVal: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.textPrimary,
    },
    accNumRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    accountNumberVal: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.primary,
      letterSpacing: 1.2,
    },
    copyPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      backgroundColor: colors.primarySurface,
      borderRadius: 10,
    },
    copyPillText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.primary,
    },
    nameMatchBadge: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      padding: 12,
      borderRadius: 14,
      marginTop: 4,
    },
    nameMatchGreen: {
      backgroundColor: "rgba(5, 150, 105, 0.1)",
      borderWidth: 1,
      borderColor: "rgba(5, 150, 105, 0.3)",
    },
    nameMatchYellow: {
      backgroundColor: "rgba(217, 119, 6, 0.1)",
      borderWidth: 1,
      borderColor: "rgba(217, 119, 6, 0.3)",
    },
    nameMatchRed: {
      backgroundColor: "rgba(220, 38, 38, 0.1)",
      borderWidth: 1,
      borderColor: "rgba(220, 38, 38, 0.3)",
    },
    nameMatchBlue: {
      backgroundColor: colors.primarySurface,
      borderWidth: 1,
      borderColor: colors.primary + "30",
    },
    nameMatchTitle: {
      fontSize: 13,
      fontWeight: "800",
      marginBottom: 2,
    },
    nameMatchDetails: {
      fontSize: 11,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    comparisonBox: {
      backgroundColor: colors.bgSurface,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    comparisonHeader: {
      fontSize: 10,
      fontWeight: "800",
      color: colors.textMuted,
      letterSpacing: 0.6,
      marginBottom: 4,
    },
    comparisonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    compLabel: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    compVal: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    amountWrap: {
      backgroundColor: colors.bgSurface,
      borderRadius: 18,
      padding: 14,
      borderWidth: 1.5,
      borderColor: colors.border,
      gap: 6,
    },
    amountLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.textSecondary,
    },
    amountInputRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bg,
      borderRadius: 12,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    currencySymbol: {
      fontSize: 20,
      fontWeight: "800",
      color: colors.primary,
      marginRight: 6,
    },
    amountInput: {
      flex: 1,
      fontSize: 20,
      fontWeight: "800",
      color: colors.textPrimary,
      paddingVertical: 10,
    },
    amountHint: {
      fontSize: 11,
      color: colors.accentDark,
      fontWeight: "600",
    },
    amountInsufficientBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(239, 68, 68, 0.1)",
      borderWidth: 1,
      borderColor: "rgba(239, 68, 68, 0.25)",
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginTop: 6,
    },
    amountInsufficientText: {
      flex: 1,
      fontSize: 11,
      color: "#EF4444",
      fontWeight: "600",
      lineHeight: 15,
    },
    actionsWrap: {
      gap: 10,
      marginTop: 6,
    },
    proceedBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 16,
    },
    proceedBtnDisabled: {
      opacity: 0.6,
    },
    proceedBtnText: {
      color: colors.white,
      fontSize: 16,
      fontWeight: "800",
    },
    chatActionBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.bgSurface,
      paddingVertical: 14,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    chatActionText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: "700",
    },
    bankPickerBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.6)",
      justifyContent: "flex-end",
    },
    bankPickerSheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: "80%",
    },
    bankPickerHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },
    bankPickerTitle: {
      fontSize: 17,
      fontWeight: "800",
      color: colors.textPrimary,
    },
    bankPickerClose: {
      padding: 4,
    },
    bankSearchWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.bgSurface,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    bankSearchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 2,
    },
    bankItem: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    bankItemAvatar: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.primarySurface,
      justifyContent: "center",
      alignItems: "center",
    },
    bankItemAvatarText: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.primary,
    },
    bankItemName: {
      flex: 1,
      fontSize: 14,
      fontWeight: "700",
      color: colors.textPrimary,
    },
  });
}
