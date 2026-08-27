import Sidebar from "@/components/sidebar";
import AppLogo from "@/components/ui/app-logo";
import CopiedToast from "@/components/ui/copied-toast";
import TransferVerificationModal from "@/components/transfer-verification-modal";
import BiometricSetupModal from "@/components/biometric-setup-modal";
import ImageActionSheet from "@/components/image-action-sheet";
import ImageAccountResolutionModal from "@/components/image-account-resolution-modal";
import ProductTourModal from "@/components/product-tour-modal";
import { VoiceRecordingSheet } from "@/components/voice-recording-sheet";
import { VoiceTransferBar } from "@/components/voice-transfer-bar";
import { VoiceMessageBubble } from "@/components/voice-message-bubble";
import { Colors } from "@/constants/colors";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import { useProductTour } from "@/lib/product-tour-context";
import { supabase } from "@/lib/supabase";
import { checkBiometricSupport, isBiometricLoginEnabled } from "@/lib/biometrics";
import { calculateTransferFeeBreakdown, calculateTransferFee } from "@/lib/fee";
import { CacheRepository } from "@/lib/repositories/cache-repository";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  type: string;
  content: string;
  data?: any;
  created_at: string;
  timestamp: string;
}

// ─────────────────────────────────────────────
// HEADER
// ─────────────────────────────────────────────
function ChatHeader({
  balanceHidden,
  toggleBalance,
  onOpenSidebar,
  onNewChat,
  sessionTitle,
}: {
  balanceHidden: boolean;
  toggleBalance: () => void;
  onOpenSidebar: () => void;
  onNewChat: () => void;
  sessionTitle?: string | null;
}) {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const hdr = React.useMemo(() => getHdr(colors), [colors]);
  const [copied, setCopied] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedDetails, setCopiedDetails] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const balance = profile?.balance ?? 0;
  const accountNumber = profile?.account_number || "Pending...";
  const bankName = profile?.bank_name || "Easi Bank";
  const firstName = profile?.first_name || "";
  const lastName = profile?.last_name || "";
  const tier = profile?.tier || "Tier 1";

  const handleCopy = async () => {
    if (profile?.account_number) {
      try {
        await Clipboard.setStringAsync(profile.account_number);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (err) {
        console.error("Error copying account number:", err);
      }
    }
    setCopied(true);
    setCopiedCard(true);
    setTimeout(() => {
      setCopied(false);
      setCopiedCard(false);
    }, 2000);
  };

  const handleCopyDetails = async () => {
    const details = `Account Name: ${firstName} ${lastName}\nBank Name: ${bankName}\nAccount Number: ${accountNumber}`;
    try {
      await Clipboard.setStringAsync(details);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error("Error copying account details:", err);
    }
    setCopiedDetails(true);
    setTimeout(() => setCopiedDetails(false), 2000);
  };

  const fmt = (n: number) =>
    `₦${n.toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;

  // Animated Height for Drawer
  const panY = useRef(new Animated.Value(0)).current;
  const isExpandedRef = useRef(false);

  const drawerHeight = panY.interpolate({
    inputRange: [0, 265],
    outputRange: [0, 265],
    extrapolate: "clamp",
  });

  const animateTo = useCallback(
    (targetVal: number) => {
      panY.stopAnimation();
      Animated.timing(panY, {
        toValue: targetVal,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [panY]
  );

  // We can also toggle the drawer programmatically
  const toggleDrawer = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nextState = !isExpandedRef.current;
    isExpandedRef.current = nextState;
    setIsExpanded(nextState);
    animateTo(nextState ? 265 : 0);
  }, [animateTo]);

  // Configure PanResponder for drag to expand
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only capture definitive vertical drag movements
        return (
          Math.abs(gestureState.dy) > 10 &&
          Math.abs(gestureState.dy) > Math.abs(gestureState.dx)
        );
      },
      onPanResponderGrant: () => {
        panY.stopAnimation();
      },
      onPanResponderMove: (_, gestureState) => {
        const startVal = isExpandedRef.current ? 265 : 0;
        const target = Math.min(265, Math.max(0, startVal + gestureState.dy));
        panY.setValue(target);
      },
      onPanResponderRelease: (_, gestureState) => {
        const startVal = isExpandedRef.current ? 265 : 0;
        const finalVal = startVal + gestureState.dy;

        let shouldOpen = isExpandedRef.current;
        if (gestureState.dy > 40 || gestureState.vy > 0.5) {
          shouldOpen = true;
        } else if (gestureState.dy < -40 || gestureState.vy < -0.5) {
          shouldOpen = false;
        } else {
          shouldOpen = finalVal > 130;
        }

        isExpandedRef.current = shouldOpen;
        setIsExpanded(shouldOpen);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        animateTo(shouldOpen ? 265 : 0);
      },
    })
  ).current;

  // Space out account number for credit card visual
  const formattedCardNumber = accountNumber !== "Pending..."
    ? accountNumber.replace(/(\d{4}|\d{3})(?=\d)/g, "$1 ").trim()
    : "Pending...";

  const limitText = tier === "Tier 1" 
    ? "Daily Limit: ₦50,000" 
    : tier === "Tier 2" 
    ? "Daily Limit: ₦200,000" 
    : "Daily Limit: Unlimited";

  return (
    <View style={hdr.container}>
      <View style={hdr.wrapper}>
        {/* Left: hamburger */}
        <TouchableOpacity
          style={hdr.menuBtn}
          onPress={onOpenSidebar}
          activeOpacity={0.7}
        >
          <View style={hdr.menuLine} />
          <View style={[hdr.menuLine, { width: 13 }]} />
          <View style={[hdr.menuLine, { width: 18 }]} />
        </TouchableOpacity>

        {/* Centre: balance / title */}
        <TouchableOpacity
          style={hdr.centre}
          onPress={toggleBalance}
          activeOpacity={0.8}
        >
          <Text style={hdr.balLabel}>
            {sessionTitle ? sessionTitle : "Available balance"}
          </Text>
          <View style={hdr.balRow}>
            <Text style={hdr.balAmount}>
              {balanceHidden ? "₦ ••••••" : fmt(balance)}
            </Text>
            <Ionicons
              name={balanceHidden ? "eye-off-outline" : "eye-outline"}
              size={15}
              color={colors.textMuted}
            />
          </View>
        </TouchableOpacity>

        {/* Right: New Chat + account pill */}
        <View style={hdr.right}>
          <TouchableOpacity
            style={hdr.newChatBtn}
            onPress={onNewChat}
            activeOpacity={0.75}
          >
            <Ionicons name="create-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={hdr.accPill}
            onPress={handleCopy}
            activeOpacity={0.75}
          >
            <Text style={hdr.accNum}>{copied ? "✓ Copied" : accountNumber}</Text>
            <Text style={hdr.accBank}>{bankName}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Account Info Dropdown Drawer (Top Sheet) */}
      <Animated.View style={[hdr.drawer, { height: drawerHeight }]}>
        <View style={hdr.drawerContent}>
          {/* Card Container */}
          <View style={hdr.card}>
            <View style={hdr.cardHeader}>
              <Text style={hdr.cardBankName}>{bankName.toUpperCase()}</Text>
              <View style={hdr.tierBadge}>
                <Text style={hdr.tierText}>{tier.toUpperCase()}</Text>
              </View>
            </View>

            <View style={hdr.cardBalanceSection}>
              <Text style={hdr.cardLabel}>ACCOUNT BALANCE</Text>
              <Text style={hdr.cardBalanceAmount}>{fmt(balance)}</Text>
            </View>
            
            <View style={hdr.cardMiddle}>
              <Text style={hdr.cardNumber}>{formattedCardNumber}</Text>
            </View>
            
            <View style={hdr.cardFooter}>
              <View>
                <Text style={hdr.cardLabel}>ACCOUNT HOLDER</Text>
                <Text style={hdr.cardHolderName}>
                  {firstName && lastName ? `${firstName} ${lastName}` : "Valued Customer"}
                </Text>
              </View>
              <TouchableOpacity style={hdr.cardCopyBtn} onPress={handleCopy} activeOpacity={0.7}>
                <Ionicons name="copy-outline" size={13} color={colors.accent} />
                <Text style={hdr.cardCopyText}>{copiedCard ? "Copied" : "Copy"}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Action Row */}
          <View style={hdr.actionRow}>
            <Text style={hdr.limitText}>{limitText}</Text>
            <TouchableOpacity style={hdr.shareBtn} onPress={handleCopyDetails} activeOpacity={0.7}>
              <Ionicons name="copy-outline" size={13} color={colors.primary} />
              <Text style={hdr.shareBtnText}>{copiedDetails ? "Copied Details!" : "Copy Full Details"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>

      {/* Pull-down Drag Handle */}
      <View style={hdr.handleWrap} {...panResponder.panHandlers}>
        <TouchableOpacity onPress={toggleDrawer} style={hdr.handlePressable} activeOpacity={0.8}>
          <View style={hdr.handleLine} />
          <Ionicons 
            name={isExpanded ? "chevron-up" : "chevron-down"} 
            size={11} 
            color={colors.textMuted} 
            style={{ marginTop: 1 }}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function getHdr(colors: any) {
  return StyleSheet.create({
    container: {
      zIndex: 10,
      backgroundColor: colors.bg,
    },
    wrapper: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: colors.bg,
      gap: 8,
    },
    menuBtn: {
      width: 36,
      height: 36,
      justifyContent: "center",
      alignItems: "flex-start",
      gap: 4,
      paddingLeft: 2,
      flexShrink: 0,
    },
    menuLine: {
      height: 2,
      width: 18,
      borderRadius: 2,
      backgroundColor: colors.textPrimary,
    },
    centre: { flex: 1, alignItems: "center" },
    balLabel: {
      fontSize: 10,
      color: colors.textMuted,
      fontWeight: "600",
      letterSpacing: 0.4,
      textTransform: "uppercase",
    },
    balRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
    balAmount: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    right: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 },
    newChatBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: colors.primarySurface,
      justifyContent: "center",
      alignItems: "center",
    },
    accPill: {
      backgroundColor: colors.primaryMuted,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: colors.borderMedium,
      paddingHorizontal: 14,
      paddingVertical: 6,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 100,
    },
    accNum: { 
      fontSize: 13, 
      fontWeight: "800", 
      color: colors.primary,
      letterSpacing: 0.2,
    },
    accBank: { 
      fontSize: 10.5, 
      fontWeight: "800",
      color: colors.textSecondary, 
      textTransform: "uppercase",
      marginTop: 2, 
    },
    drawer: {
      overflow: "hidden",
      backgroundColor: colors.bg,
    },
    drawerContent: {
      paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
    gap: 12,
  },
  card: {
    width: "100%",
    borderRadius: 16,
    padding: 16,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardBankName: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
  },
  tierBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tierText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  cardBalanceSection: {
    marginTop: 4,
  },
  cardBalanceAmount: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "800",
    marginTop: 2,
  },
  cardMiddle: {
    paddingVertical: 6,
    alignItems: "center",
  },
  cardNumber: {
    color: colors.white,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 2,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  cardLabel: {
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  cardHolderName: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  cardCopyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  cardCopyText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
    marginTop: 2,
  },
  limitText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primarySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  shareBtnText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  handleWrap: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    height: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  handlePressable: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 2,
  },
  handleLine: {
    width: 32,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: colors.borderMedium,
  },
});
}

// ─────────────────────────────────────────────
// USER BUBBLE
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// USER BUBBLE
// ─────────────────────────────────────────────
function UserBubble({
  text,
  timestamp,
  onCopy,
}: {
  text: string;
  timestamp: string;
  onCopy?: (text: string) => void;
}) {
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  return (
    <View style={bbl.userOuter}>
      <TouchableOpacity
        activeOpacity={0.9}
        onLongPress={() => onCopy?.(text)}
        style={bbl.userBubble}
      >
        <Text style={bbl.userText}>{text}</Text>
      </TouchableOpacity>
      <Text style={bbl.ts}>{timestamp}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// AI BUBBLE
// ─────────────────────────────────────────────
function AIBubble({
  text,
  timestamp,
  onCopy,
}: {
  text: string;
  timestamp: string;
  onCopy?: (text: string) => void;
}) {
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => onCopy?.(text)}
          style={bbl.aiBubble}
        >
          <Text style={bbl.aiText}>{text}</Text>
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function InsightBubble({
  text,
  timestamp,
  data,
  onCopy,
}: {
  text: string;
  timestamp: string;
  data?: any;
  onCopy?: (text: string) => void;
}) {
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);
  const summary = data?.summary ?? text;
  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => onCopy?.(summary)}
          style={[bbl.aiBubble, bbl.cardBubble]}
        >
          <Text style={bbl.cardTitle}>
            {data?.category ?? "Spending Insight"}
          </Text>
          <Text style={bbl.aiText}>{summary}</Text>
          {typeof data?.total === "number" ? (
            <Text style={bbl.cardMeta}>
              Total: ₦{data.total.toLocaleString("en-NG")}
            </Text>
          ) : null}
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function TransferBubble({
  text,
  timestamp,
  data,
  onCopy,
}: {
  text: string;
  timestamp: string;
  data?: any;
  onCopy?: (text: string) => void;
}) {
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);
  const recipient = data?.recipient?.name ?? data?.recipient_name ?? data?.recipientName ?? "Recipient";
  const bank = data?.recipient?.bankName ?? data?.bank_name ?? data?.bankName ?? "Bank";
  const accountNumber =
    data?.recipient?.accountNumber ?? data?.account_number ?? data?.accountNumber ?? "Pending";
  const amount =
    typeof data?.amount === "number"
      ? `₦${data.amount.toLocaleString("en-NG")}`
      : "Amount pending";
  const fee =
    typeof data?.fee === "number"
      ? `₦${data.fee.toFixed(2)}`
      : null;

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => onCopy?.(`${recipient} - ${bank} (${accountNumber}): ${amount}`)}
          style={[bbl.aiBubble, bbl.cardBubble]}
        >
          <Text style={bbl.cardTitle}>Transfer Summary</Text>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardMeta}>{accountNumber}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {fee ? <Text style={bbl.cardMeta}>Fee: {fee}</Text> : null}
          <Text style={[bbl.aiText, { marginTop: 8 }]}>{text}</Text>
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function TransferConfirmationBubble({
  text,
  timestamp,
  data,
  onConfirm,
  onCancel,
  onCopy,
  isProcessing = false,
  isConfirmed = false,
  isFailed = false,
}: {
  text: string;
  timestamp: string;
  data?: any;
  onConfirm: () => void;
  onCancel: () => void;
  onCopy?: (text: string) => void;
  isProcessing?: boolean;
  isConfirmed?: boolean;
  isFailed?: boolean;
}) {
  const { profile } = useAuth();
  const recipient = data?.recipient_name ?? "Recipient";
  const bank = data?.bank_name ?? "Bank";
  const accountNumber = data?.account_number ?? "Pending";
  const numAmount = typeof data?.amount === "number" ? data.amount : 0;
  const numFee = typeof data?.fee === "number" ? data.fee : calculateTransferFee(numAmount);
  const numTotal = typeof data?.total === "number" ? data.total : (numAmount + numFee);
  const userBalance = profile?.balance ?? 0;
  const isInsufficient = numTotal > 0 && userBalance < numTotal;

  const amount =
    typeof data?.amount === "number"
      ? `₦${data.amount.toLocaleString("en-NG")}`
      : "Amount pending";
  const fee =
    typeof data?.fee === "number"
      ? `₦${data.fee.toFixed(2)}`
      : numFee > 0
      ? `₦${numFee.toFixed(2)}`
      : null;
  const total =
    typeof data?.total === "number"
      ? `₦${data.total.toLocaleString("en-NG")}`
      : numTotal > 0
      ? `₦${numTotal.toLocaleString("en-NG")}`
      : null;

  const { colors } = useTheme();
  const confirmStyles = React.useMemo(() => getConfirmStyles(colors), [colors]);
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  const isDisabled = isProcessing || isConfirmed;

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.95}
          onLongPress={() => onCopy?.(`Confirm Transfer: ${recipient} - ${bank} (${accountNumber}): ${amount}`)}
          style={[
            bbl.aiBubble,
            bbl.cardBubble,
            { borderColor: isConfirmed ? "#00E5A0" : isInsufficient ? "#EF4444" : colors.primary },
          ]}
        >
          <Text style={bbl.cardTitle}>
            {isConfirmed ? "Transfer Confirmed" : "Confirm Transfer"}
          </Text>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardMeta}>{accountNumber}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {fee ? <Text style={bbl.cardMeta}>Fee: {fee}</Text> : null}
          {total ? (
            <Text
              style={[
                bbl.cardMeta,
                { fontWeight: "700", color: colors.textPrimary },
              ]}
            >
              Total: {total}
            </Text>
          ) : null}

          {isInsufficient && !isConfirmed && (
            <View style={confirmStyles.insufficientBanner}>
              <Ionicons name="alert-circle" size={16} color="#EF4444" />
              <View style={{ flex: 1 }}>
                <Text style={confirmStyles.insufficientTitle}>Insufficient Balance</Text>
                <Text style={confirmStyles.insufficientSub}>
                  Available: ₦{userBalance.toLocaleString("en-NG", { minimumFractionDigits: 2 })} • Shortfall: ₦{(numTotal - userBalance).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                </Text>
              </View>
            </View>
          )}

          <View style={confirmStyles.btnRow}>
            <TouchableOpacity
              style={[
                confirmStyles.cancelBtn,
                isDisabled && confirmStyles.disabledBtn,
              ]}
              onPress={onCancel}
              disabled={isDisabled}
              activeOpacity={0.7}
            >
              <Ionicons
                name="close-circle-outline"
                size={16}
                color={colors.textMuted}
              />
              <Text style={confirmStyles.cancelText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                confirmStyles.confirmBtn,
                isDisabled && confirmStyles.disabledBtn,
                isConfirmed && { backgroundColor: "#00E5A0" },
              ]}
              onPress={onConfirm}
              disabled={isDisabled}
              activeOpacity={0.7}
            >
              {isProcessing ? (
                <>
                  <ActivityIndicator size="small" color={colors.white} />
                  <Text style={confirmStyles.confirmText}>Processing...</Text>
                </>
              ) : isConfirmed ? (
                <>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={colors.white}
                  />
                  <Text style={confirmStyles.confirmText}>Confirmed</Text>
                </>
              ) : (
                <>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={colors.white}
                  />
                  <Text style={confirmStyles.confirmText}>
                    {isFailed ? "Retry Confirm" : "Confirm"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function TransferResultBubble({
  text,
  timestamp,
  data,
  onCopy,
}: {
  text: string;
  timestamp: string;
  data?: any;
  onCopy?: (text: string) => void;
}) {
  const isSuccess = data?.status !== "failed";
  const recipient = data?.recipient_name ?? "Recipient";
  const bank = data?.bank_name ?? "Bank";
  const amount =
    typeof data?.amount === "number"
      ? `₦${data.amount.toLocaleString("en-NG")}`
      : "";
  const reference = data?.reference ?? "";
  const balanceAfter =
    typeof data?.balance_after === "number"
      ? `₦${data.balance_after.toLocaleString("en-NG", { minimumFractionDigits: 2 })}`
      : null;
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => onCopy?.(`${text} (Ref: ${reference})`)}
          style={[
            bbl.aiBubble,
            bbl.cardBubble,
            { borderColor: isSuccess ? "#00E5A0" : "#FF4D6D" },
          ]}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginBottom: 6,
            }}
          >
            <Ionicons
              name={isSuccess ? "checkmark-circle" : "close-circle"}
              size={20}
              color={isSuccess ? "#00E5A0" : "#FF4D6D"}
            />
            <Text
              style={[
                bbl.cardTitle,
                { marginBottom: 0, color: isSuccess ? "#00E5A0" : "#FF4D6D" },
              ]}
            >
              {isSuccess ? "Transfer Sent" : "Transfer Failed"}
            </Text>
          </View>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {reference ? <Text style={bbl.cardMeta}>Ref: {reference}</Text> : null}
          {balanceAfter ? (
            <Text style={[bbl.cardMeta, { marginTop: 4 }]}>
              New Balance: {balanceAfter}
            </Text>
          ) : null}
          <Text style={[bbl.aiText, { marginTop: 8 }]}>{text}</Text>
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function getConfirmStyles(colors: any) {
  return StyleSheet.create({
    btnRow: {
      flexDirection: "row",
      gap: 10,
      marginTop: 14,
    },
    cancelBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bgSurface,
    },
    cancelText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textMuted,
    },
    confirmBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    confirmText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.white,
    },
    disabledBtn: {
      opacity: 0.6,
    },
    insufficientBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: "rgba(239, 68, 68, 0.12)",
      borderColor: "rgba(239, 68, 68, 0.3)",
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginTop: 10,
    },
    insufficientTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: "#EF4444",
    },
    insufficientSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
  });
}

function getBbl(colors: any) {
  return StyleSheet.create({
    userOuter: { alignItems: "flex-end", paddingHorizontal: 16, marginBottom: 2 },
    userBubble: {
      maxWidth: width * 0.74,
      backgroundColor: colors.bubbleUser,
      borderRadius: 20,
      borderBottomRightRadius: 5,
      paddingHorizontal: 16,
      paddingVertical: 11,
    },
    userText: {
      color: colors.white,
      fontSize: 15,
      lineHeight: 22,
      fontWeight: "500",
    },

    aiOuter: {
      flexDirection: "row",
      alignItems: "flex-end",
      paddingHorizontal: 16,
      marginBottom: 2,
      gap: 8,
    },
    aiMark: {
      width: 28,
      height: 28,
      borderRadius: 9,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
      flexShrink: 0,
    },
    aiMarkText: { fontSize: 12, fontWeight: "800", color: colors.accent },
    aiBubble: {
      maxWidth: width * 0.74,
      backgroundColor: colors.bubbleAI,
      borderRadius: 20,
      borderBottomLeftRadius: 5,
      paddingHorizontal: 16,
      paddingVertical: 11,
    },
    cardBubble: {
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 14,
    },
    aiText: {
      color: colors.textPrimary,
      fontSize: 15,
      lineHeight: 22,
      fontWeight: "400",
    },
    cardTitle: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginBottom: 6,
    },
    cardLine: {
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: "700",
      marginBottom: 2,
    },
    cardMeta: {
      color: colors.textMuted,
      fontSize: 12,
      marginTop: 2,
    },
    cardAmount: {
      color: colors.primary,
      fontSize: 18,
      fontWeight: "800",
      marginTop: 8,
    },
    ts: { fontSize: 10, color: colors.textMuted, marginTop: 4 },
  });
}

// ─────────────────────────────────────────────
// TYPING INDICATOR
// ─────────────────────────────────────────────
function TypingIndicator() {
  const { colors } = useTheme();
  const bbl = React.useMemo(() => getBbl(colors), [colors]);
  const typ = React.useMemo(() => getTyp(colors), [colors]);

  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    dots.forEach((dot, i) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(dot, {
            toValue: -4,
            duration: 250,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 250,
            useNativeDriver: true,
          }),
          Animated.delay(400),
        ]),
      ).start();
    });
  }, []);

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View
        style={[bbl.aiBubble, { paddingVertical: 14, paddingHorizontal: 18 }]}
      >
        <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
          {dots.map((dot, i) => (
            <Animated.View
              key={i}
              style={[typ.dot, { transform: [{ translateY: dot }] }]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function getTyp(colors: any) {
  return StyleSheet.create({
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.textMuted,
    },
  });
}

function EmptyChatState({
  onSelectPrompt,
  onOpenTour,
}: {
  onSelectPrompt: (prompt: string) => void;
  onOpenTour?: () => void;
}) {
  const { colors } = useTheme();
  const { profile } = useAuth();

  const prompts = [
    "send 2k to 9153065907 opay",
    "Send ₦5,000 to 7040851003 OPay",
    "Check my account balance",
    "What's the total i've spent today?",
  ];

  return (
    <View style={emptyStyles.container}>
      <View style={[emptyStyles.iconCircle, { backgroundColor: colors.primaryMuted }]}>
        <AppLogo size={36} />
      </View>
      <Text style={[emptyStyles.title, { color: colors.textPrimary }]}>
        Hey {profile?.first_name || "there"}! 👋
      </Text>
      <Text style={[emptyStyles.subtitle, { color: colors.textSecondary }]}>
        I&apos;m Easi, your AI financial assistant. Ask me anything or tap a prompt below to get started:
      </Text>

      {onOpenTour && (
        <Pressable
          style={({ pressed }) => [
            emptyStyles.tourBanner,
            { backgroundColor: colors.primarySurface, borderColor: colors.primaryMuted },
            pressed && { opacity: 0.75 },
          ]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onOpenTour();
          }}
        >
          <View style={[emptyStyles.tourIconCircle, { backgroundColor: colors.primary }]}>
            <Ionicons name="sparkles" size={14} color={colors.white} />
          </View>
          <View style={emptyStyles.tourTextWrap}>
            <Text style={[emptyStyles.tourTitle, { color: colors.primary }]}>
              Take App Feature Tour
            </Text>
            <Text style={[emptyStyles.tourSubtitle, { color: colors.textSecondary }]}>
              Learn Voice Transfers, Copy NUBAN & Snap-to-Pay
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </Pressable>
      )}

      <View style={emptyStyles.promptWrap}>
        {prompts.map((p) => (
          <Pressable
            key={p}
            style={({ pressed }) => [
              emptyStyles.promptPill,
              { backgroundColor: colors.bgSurface, borderColor: colors.border },
              pressed && { opacity: 0.7, backgroundColor: colors.primarySurface, borderColor: colors.primary },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onSelectPrompt(p);
            }}
          >
            <Ionicons name="sparkles-outline" size={14} color={colors.primary} />
            <Text style={[emptyStyles.promptText, { color: colors.textPrimary }]}>{p}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const emptyStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 24,
    gap: 10,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 4,
  },
  tourBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    marginVertical: 4,
  },
  tourIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  tourTextWrap: {
    flex: 1,
  },
  tourTitle: {
    fontSize: 13,
    fontWeight: "800",
  },
  tourSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  promptWrap: {
    width: "100%",
    gap: 8,
    marginTop: 4,
  },
  promptPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  promptText: {
    fontSize: 13.5,
    fontWeight: "600",
  },
});

// ─────────────────────────────────────────────
// COMPOSER
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// BANK SELECTION (Redesigned — unified premium cards)
// ─────────────────────────────────────────────

const getBankInitials = (name: string) => {
  const words = name.replace(/[()]/g, "").split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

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

function BankSelectionBubble({
  text,
  timestamp,
  data,
  allBanks,
  onSelectBank,
  onCopy,
}: {
  text: string;
  timestamp: string;
  data?: any;
  allBanks?: Array<{ name: string; code: string; slug?: string }>;
  onSelectBank: (bankName: string) => void;
  onCopy?: (text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const { colors } = useTheme();
  const bankSelStyles = React.useMemo(() => getBankSelStyles(colors), [colors]);
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  const attemptedBank = data?.attempted_bank || data?.bank_name || "";
  const fullBankDirectory = allBanks && allBanks.length > 0 ? allBanks : POPULAR_BANKS;
  const bankList = data?.popular_banks || POPULAR_BANKS;

  const filteredBanks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return bankList;
    }
    const cleanQ = q.replace(/[^a-z0-9]/g, "");
    return fullBankDirectory.filter((b: any) => {
      const nameLower = b.name.toLowerCase();
      const codeMatch = b.code && (b.code === q || b.code.startsWith(q));
      const nameMatch = nameLower.includes(q);
      const cleanName = nameLower.replace(/[^a-z0-9]/g, "");
      const cleanMatch = cleanName.includes(cleanQ);
      return codeMatch || nameMatch || cleanMatch;
    });
  }, [search, fullBankDirectory, bankList]);

  const handleSelect = (bankName: string) => {
    if (selected) return;
    setSelected(bankName);
    onSelectBank(bankName);
  };

  return (
    <View style={bbl.aiOuter}>
      <AppLogo size={28} />
      <View style={{ flex: 1 }}>
        <TouchableOpacity
          activeOpacity={0.95}
          onLongPress={() => onCopy?.(text)}
          style={[bbl.aiBubble, bbl.cardBubble, { borderColor: colors.primary }]}
        >
          {/* Header with accent stripe */}
          <View style={bankSelStyles.header}>
            <View style={bankSelStyles.headerAccent} />
            <View style={bankSelStyles.headerContent}>
              <View style={bankSelStyles.headerIconWrap}>
                <Ionicons
                  name={selected ? "checkmark-circle" : "business"}
                  size={16}
                  color={colors.white}
                />
              </View>
              <Text style={bankSelStyles.headerTitle}>
                {selected ? "Bank Selected ✓" : "Select Recipient Bank"}
              </Text>
            </View>
          </View>

          {/* Subtitle */}
          <Text style={bankSelStyles.subtitle}>
            {selected
              ? `You chose ${selected} as the recipient bank.`
              : attemptedBank
              ? `Couldn't find "${attemptedBank}". Pick from the banks below:`
              : text || "Tap a bank below to continue your transfer:"}
          </Text>

          {!selected ? (
            <>
              {/* Elevated Search Bar */}
              <View style={bankSelStyles.searchWrap}>
                <View style={bankSelStyles.searchIconWrap}>
                  <Ionicons name="search" size={15} color={colors.primary} />
                </View>
                <TextInput
                  style={bankSelStyles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder={`Search ${fullBankDirectory.length > 12 ? `${fullBankDirectory.length} banks` : "banks"}...`}
                  placeholderTextColor={colors.textMuted}
                />
                {search.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSearch("")}
                    style={bankSelStyles.clearBtn}
                  >
                    <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Section label */}
              <View style={bankSelStyles.sectionRow}>
                <Ionicons name="star" size={11} color={colors.accentDark} />
                <Text style={bankSelStyles.sectionLabel}>
                  {search ? `Results (${filteredBanks.length})` : "Popular Banks"}
                </Text>
              </View>

              {/* 2-Column Card Grid */}
              {filteredBanks.length > 0 ? (
                <View style={bankSelStyles.grid}>
                  {filteredBanks.slice(0, search ? 30 : 12).map((bank: any) => {
                    const initials = getBankInitials(bank.name);
                    return (
                      <TouchableOpacity
                        key={`${bank.code}-${bank.name}`}
                        style={bankSelStyles.card}
                        onPress={() => handleSelect(bank.name)}
                        activeOpacity={0.65}
                      >
                        <View style={bankSelStyles.cardAvatar}>
                          <Text style={bankSelStyles.cardAvatarText}>{initials}</Text>
                        </View>
                        <Text style={bankSelStyles.cardName} numberOfLines={1}>
                          {bank.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                /* Empty state */
                <View style={bankSelStyles.emptyState}>
                  <Ionicons
                    name="search-outline"
                    size={28}
                    color={colors.textMuted}
                  />
                  <Text style={bankSelStyles.emptyText}>
                    {`No bank found for "${search}"`}
                  </Text>
                  <Text style={bankSelStyles.emptyHint}>
                    Try searching by bank code or abbreviation
                  </Text>
                </View>
              )}
            </>
          ) : (
            /* Selected state — show the chosen bank card prominently */
            <View style={bankSelStyles.selectedWrap}>
              {(() => {
                const initials = getBankInitials(selected);
                return (
                  <View style={bankSelStyles.selectedCard}>
                    <View style={bankSelStyles.selectedAvatar}>
                      <Text style={bankSelStyles.selectedAvatarText}>
                        {initials}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={bankSelStyles.selectedName}>
                        {selected}
                      </Text>
                      <Text style={bankSelStyles.selectedHint}>Recipient bank</Text>
                    </View>
                    <View style={bankSelStyles.selectedCheck}>
                      <Ionicons name="checkmark" size={14} color={colors.primary} />
                    </View>
                  </View>
                );
              })()}
            </View>
          )}
        </TouchableOpacity>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function getBankSelStyles(colors: any) {
  return StyleSheet.create({
    // Header
    header: {
      marginBottom: 8,
      marginTop: -2,
    },
    headerAccent: {
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.accent,
      width: 40,
      marginBottom: 10,
    },
    headerContent: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    headerIconWrap: {
      width: 26,
      height: 26,
      borderRadius: 8,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    headerTitle: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.primary,
      letterSpacing: 0.3,
    },

    // Subtitle
    subtitle: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 20,
      marginBottom: 12,
    },

    // Search
    searchWrap: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bg,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: colors.primary + "30",
      paddingHorizontal: 4,
      paddingVertical: 2,
      marginBottom: 12,
      gap: 4,
    },
    searchIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.primaryMuted,
      justifyContent: "center",
      alignItems: "center",
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      fontWeight: "500",
      paddingVertical: 6,
    },
    clearBtn: {
      padding: 6,
    },

    // Section label
    sectionRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginBottom: 8,
    },
    sectionLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.8,
    },

    // 2-Column grid
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    card: {
      width: "47.5%" as any,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.bgInput,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    cardAvatar: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.primarySurface,
      justifyContent: "center",
      alignItems: "center",
    },
    cardAvatarText: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.primary,
      letterSpacing: 0.3,
    },
    cardName: {
      flex: 1,
      fontSize: 12,
      fontWeight: "700",
      color: colors.textPrimary,
    },

    // Empty state
    emptyState: {
      alignItems: "center",
      paddingVertical: 20,
      gap: 6,
    },
    emptyText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    emptyHint: {
      fontSize: 12,
      color: colors.textMuted,
    },

    // Selected state
    selectedWrap: {
      marginTop: 4,
    },
    selectedCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: colors.primary,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 14,
    },
    selectedAvatar: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: "rgba(255, 255, 255, 0.2)",
      justifyContent: "center",
      alignItems: "center",
    },
    selectedAvatarText: {
      fontSize: 15,
      fontWeight: "800",
      color: colors.white,
    },
    selectedName: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.white,
    },
    selectedHint: {
      fontSize: 11,
      color: "rgba(255, 255, 255, 0.7)",
      marginTop: 2,
    },
    selectedCheck: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.accent,
      justifyContent: "center",
      alignItems: "center",
    },
  });
}

const COMMON_PHRASES = [
  "Send 3k to 9153065907 OPAY...",
  "Transfer ₦5,000 to Abbey at GTBank...",
  "Send ₦10,000 to 0123456789 Zenith Bank...",
  "Check my available balance...",
  "How much did I spend on food this month?...",
  "Send ₦2,500 to Moniepoint 50515...",
];

function useAnimatedPlaceholder(active: boolean) {
  const [placeholderText, setPlaceholderText] = useState("");

  useEffect(() => {
    if (!active) {
      setPlaceholderText("");
      return;
    }

    let phraseIdx = 0;
    let charIdx = 0;
    let isDeleting = false;
    let timerId: any;

    function tick() {
      const phrase = COMMON_PHRASES[phraseIdx];

      if (!isDeleting) {
        charIdx++;
        setPlaceholderText(phrase.slice(0, charIdx));

        if (charIdx >= phrase.length) {
          isDeleting = true;
          timerId = setTimeout(tick, 1800);
          return;
        }
        timerId = setTimeout(tick, 50);
      } else {
        charIdx--;
        setPlaceholderText(phrase.slice(0, charIdx));

        if (charIdx <= 0) {
          isDeleting = false;
          phraseIdx = (phraseIdx + 1) % COMMON_PHRASES.length;
          timerId = setTimeout(tick, 350);
          return;
        }
        timerId = setTimeout(tick, 25);
      }
    }

    timerId = setTimeout(tick, 100);

    return () => clearTimeout(timerId);
  }, [active]);

  return placeholderText;
}

function Composer({
  value,
  onChangeText,
  onSend,
  onPressImage,
  onSendAudio,
}: {
  value: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
  onPressImage?: () => void;
  onSendAudio: (audioData: {
    base64: string;
    mimeType: string;
    durationMs: number;
    uri: string;
  }) => void;
}) {
  const { colors } = useTheme();
  const cmp = React.useMemo(() => getCmp(colors), [colors]);

  const [focused, setFocused] = useState(false);
  const hasText = value.trim().length > 0;
  const animatedPlaceholder = useAnimatedPlaceholder(!value && !focused);

  return (
    <View style={cmp.outer}>
      <VoiceTransferBar
        hasText={hasText}
        onSendText={onSend}
        onSendAudio={onSendAudio}
      >
        <View style={[cmp.inputContainer, focused && cmp.inputContainerFocused]}>
          <TouchableOpacity
            style={cmp.iconBtn}
            onPress={onPressImage}
            activeOpacity={0.7}
          >
            <Ionicons name="camera" size={21} color={colors.primary} />
          </TouchableOpacity>
          <TextInput
            style={cmp.input}
            value={value}
            onChangeText={onChangeText}
            placeholder={
              focused
                ? "Type your prompt..."
                : animatedPlaceholder || "Send money, ask anything…"
            }
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={400}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
        </View>
      </VoiceTransferBar>
    </View>
  );
}

function getCmp(colors: any) {
  return StyleSheet.create({
    outer: {
      flexDirection: "row",
      alignItems: "flex-end",
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colors.bg,
      gap: 8,
    },
    inputContainer: {
      flex: 1,
      flexDirection: "row",
      alignItems: "flex-end",
      backgroundColor: colors.bgInput,
      borderRadius: 24,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingHorizontal: 8,
      paddingVertical: 4,
      minHeight: 46,
      gap: 4,
    },
    inputContainerFocused: {
      borderColor: colors.primary,
    },
    iconBtn: {
      width: 36,
      height: 36,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 1,
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: "500",
      maxHeight: 100,
      paddingVertical: 7,
      paddingHorizontal: 4,
      lineHeight: 20,
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.bgSurface,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 1,
    },
    sendBtnActive: {
      backgroundColor: colors.primary,
    },
    voiceBtn: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 3,
    },
  });
}

function getMain(colors: any) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1 },
    listContent: { paddingTop: 16, paddingBottom: 8, flexGrow: 1 },
    composerWrap: { backgroundColor: colors.bg },
    loadingWrap: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
    },
    loadingText: { fontSize: 13, color: colors.textMuted },
  });
}

// ─────────────────────────────────────────────
// MAIN SCREEN
// ─────────────────────────────────────────────
export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { user, profile, refreshProfile } = useAuth();
  const { colors, theme } = useTheme();
  const {
    isTourVisible,
    openTour,
    closeTour,
    checkAndAutoPromptTour,
    activeStep,
  } = useProductTour();
  const main = React.useMemo(() => getMain(colors), [colors]);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [availableBanks, setAvailableBanks] = useState<Array<{ name: string; code: string; slug?: string }>>(POPULAR_BANKS);

  // Auto-prompt product tour for first-time users once profile/session is ready
  useEffect(() => {
    if (user && !isLoadingMessages) {
      const timer = setTimeout(() => {
        checkAndAutoPromptTour();
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [user, isLoadingMessages, checkAndAutoPromptTour]);

  // Pre-fetch and cache full Nigerian bank directory on chat mount
  useEffect(() => {
    let isMounted = true;
    const cacheRepo = new CacheRepository();

    async function loadAndCacheBanks() {
      try {
        // 1. Load from SQLite cache immediately (zero latency)
        const cached = await cacheRepo.getCachedBanks();
        if (cached.length > 0 && isMounted) {
          console.log("[EXPO LOG][CHAT] Loaded", cached.length, "banks from SQLite cache");
          setAvailableBanks(cached);
        }

        // 2. Fetch fresh bank list from resolve-bank-account edge function
        console.log("[EXPO LOG][CHAT] Fetching fresh bank list from resolve-bank-account (action: banks)");
        const { data, error } = await supabase.functions.invoke("resolve-bank-account", {
          body: { action: "banks" },
        });

        if (!error && data?.status && Array.isArray(data?.data) && data.data.length > 0) {
          const freshBanks = data.data.map((b: any) => ({
            name: b.name,
            code: b.code,
            slug: b.slug,
          }));
          if (isMounted) {
            setAvailableBanks(freshBanks);
          }
          await cacheRepo.cacheBanks(freshBanks);
        }
      } catch (err) {
        console.warn("[EXPO LOG][CHAT] Failed to load/cache bank list:", err);
      }
    }

    loadAndCacheBanks();
    return () => {
      isMounted = false;
    };
  }, []);

  // Transfer confirmation state tracking
  const [pendingConfirmations, setPendingConfirmations] = useState<Set<string>>(new Set());
  const [confirmedTransfers, setConfirmedTransfers] = useState<Set<string>>(new Set());
  const [failedTransfers, setFailedTransfers] = useState<Set<string>>(new Set());

  const pendingConfirmationsRef = useRef<Set<string>>(new Set());
  pendingConfirmationsRef.current = pendingConfirmations;
  const confirmedTransfersRef = useRef<Set<string>>(new Set());
  confirmedTransfersRef.current = confirmedTransfers;

  // Toast state for copying message to clipboard
  const [copiedToastVisible, setCopiedToastVisible] = useState(false);

  // Image Scan & Account Resolution modal state
  const [imageActionSheetVisible, setImageActionSheetVisible] = useState(false);
  const [imageResolutionModalVisible, setImageResolutionModalVisible] = useState(false);
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [selectedImageBase64, setSelectedImageBase64] = useState<string | null>(null);
  const [selectedImageMimeType, setSelectedImageMimeType] = useState<string>("image/jpeg");

  // Verification & Biometrics setup modal state
  const [verifyingTransferData, setVerifyingTransferData] = useState<{
    confirmationMsgId: string;
    data: any;
  } | null>(null);
  const [verificationModalVisible, setVerificationModalVisible] = useState(false);
  const [biometricSetupModalVisible, setBiometricSetupModalVisible] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometrics');
  const [voiceSheetVisible, setVoiceSheetVisible] = useState(false);

  const handleOpenImagePicker = useCallback(() => {
    setImageActionSheetVisible(true);
  }, []);

  const handleVoicePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setVoiceSheetVisible(true);
  }, []);

  const handleSelectCamera = useCallback(async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== ImagePicker.PermissionStatus.GRANTED) {
        Alert.alert(
          "Camera Permission Needed",
          "Please allow Easi AI access to your camera to scan account numbers and receipts.",
          [{ text: "OK" }]
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedImageUri(asset.uri);
        setSelectedImageBase64(asset.base64 || null);
        setSelectedImageMimeType(asset.mimeType || "image/jpeg");
        setImageResolutionModalVisible(true);
      }
    } catch (err: any) {
      console.error("[CHAT] Error launching camera:", err);
      Alert.alert("Camera Error", err?.message || "Could not open camera.");
    }
  }, []);

  const handleSelectGallery = useCallback(async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== ImagePicker.PermissionStatus.GRANTED) {
        Alert.alert(
          "Photo Library Permission Needed",
          "Please allow Easi AI access to your photo library to scan account numbers.",
          [{ text: "OK" }]
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedImageUri(asset.uri);
        setSelectedImageBase64(asset.base64 || null);
        setSelectedImageMimeType(asset.mimeType || "image/jpeg");
        setImageResolutionModalVisible(true);
      }
    } catch (err: any) {
      console.error("[CHAT] Error selecting image from gallery:", err);
      Alert.alert("Gallery Error", err?.message || "Could not open gallery.");
    }
  }, []);


  const checkBiometricSetupPrompt = useCallback(async () => {
    try {
      const { supported, enrolled, type } = await checkBiometricSupport();
      const isEnabled = await isBiometricLoginEnabled();
      const userHasBiometricEnabled = profile?.biometric_enabled || isEnabled;
      if (supported && enrolled && !userHasBiometricEnabled) {
        setBiometricType(type);
        setTimeout(() => {
          setBiometricSetupModalVisible(true);
        }, 1000);
      }
    } catch (err) {
      console.log("Error checking biometric setup prompt:", err);
    }
  }, [profile?.biometric_enabled]);

  const handleInitiateTransferVerification = useCallback((item: ChatMessageItem) => {
    const rawAmount = Number(item.data?.amount) || 0;
    const { transferFee, stampDuty, totalFee } = calculateTransferFeeBreakdown(rawAmount);
    const totalRequired = typeof item.data?.total === "number" ? item.data.total : (rawAmount + totalFee);
    const userBalance = profile?.balance ?? 0;

    if (rawAmount > 0 && userBalance < totalRequired) {
      const shortfall = totalRequired - userBalance;
      const feePhrase = stampDuty > 0 ? `including the ₦${totalFee} fee & stamp duty` : `including the ₦${totalFee} fee`;
      const nameGreeting = profile?.first_name ? `Ah, ${profile.first_name}, ` : "Ah, ";

      Alert.alert(
        "Insufficient Balance",
        `${nameGreeting}your balance isn't quite enough for this transfer. You're short of ₦${shortfall.toLocaleString("en-NG", { minimumFractionDigits: 2 })} (${feePhrase}). Please fund your account to proceed.`,
        [{ text: "OK", style: "default" }]
      );
      return;
    }

    setVerifyingTransferData({
      confirmationMsgId: item.id,
      data: item.data,
    });
    setVerificationModalVisible(true);
  }, [profile?.balance]);

  const handleCopyMessage = useCallback(async (text: string) => {
    if (!text) return;
    try {
      console.log("[EXPO LOG][CHAT] Holding message — copying to clipboard:", text.slice(0, 40));
      let copied = false;
      try {
        await Clipboard.setStringAsync(text);
        copied = true;
      } catch (e) {}

      if (!copied && typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }

      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}

      setCopiedToastVisible(true);
    } catch (err) {
      console.error("[EXPO LOG][CHAT] Error copying message to clipboard:", err);
    }
  }, []);

  const flatListRef = useRef<FlatList>(null);

  // Helper: Format message timestamp
  const formatTs = (iso: string) => {
    if (!iso)
      return new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Helper: Get initial welcome message
  const getWelcomeMessage = useCallback((): ChatMessageItem => {
    return {
      id: "welcome",
      role: "assistant",
      type: "text",
      content: `Hey ${profile?.first_name || "there"}! 👋 I'm Easi, your AI financial assistant. You can check your spending, make transfers, or ask any banking question. How can I help you today?`,
      created_at: new Date().toISOString(),
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  }, [profile]);

  // Load active session messages with SQLite cache fallback
  const loadSessionMessages = useCallback(
    async (sessionId: string, options?: { showLoading?: boolean }) => {
      if (!user) return;
      const showLoading = options?.showLoading ?? true;
      if (showLoading) setIsLoadingMessages(true);

      const cacheRepo = new CacheRepository();

      // 1. Load cached messages first for immediate rendering
      const cached = await cacheRepo.getCachedMessages(sessionId);
      if (cached.length > 0) {
        const formatted: ChatMessageItem[] = cached.map((m) => ({
          id: m.id,
          role: m.role,
          type: m.type || 'text',
          content: m.content,
          data: m.data,
          created_at: m.created_at,
          timestamp: formatTs(m.created_at),
        }));
        setMessages(formatted);
        if (showLoading) setIsLoadingMessages(false);
      }

      // 2. Fetch session details & fresh messages
      const { data: sessionData } = await supabase
        .from("chat_sessions")
        .select("title")
        .eq("id", sessionId)
        .single();

      if (sessionData) {
        setSessionTitle(sessionData.title);
      }

      const { data: msgData } = await supabase
        .from("ai_messages")
        .select("*")
        .eq("session_id", sessionId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      if (msgData && msgData.length > 0) {
        const formatted: ChatMessageItem[] = msgData.map((m: any) => ({
          id: m.id,
          role: m.role,
          type: m.type || "text",
          content: m.content,
          data: m.data,
          created_at: m.created_at,
          timestamp: formatTs(m.created_at),
        }));
        setMessages(formatted);
        // 3. Cache fresh messages into SQLite
        await cacheRepo.cacheMessages(
          sessionId,
          user.id,
          msgData.map((m: any) => ({
            id: m.id,
            role: m.role,
            type: m.type || 'text',
            content: m.content,
            data: m.data,
            created_at: m.created_at,
          }))
        );
      } else if (cached.length === 0) {
        setMessages([]);
      }

      if (showLoading) setIsLoadingMessages(false);
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: true }),
        150,
      );
    },
    [user],
  );

  const loadLatestSession = useCallback(
    async (options?: { showLoading?: boolean }) => {
      if (!user) return;

      const { data: latestSession } = await supabase
        .from("chat_sessions")
        .select("id, title")
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestSession) {
        setActiveSessionId(latestSession.id);
        setSessionTitle(latestSession.title);
        await loadSessionMessages(latestSession.id, options);
      } else {
        setActiveSessionId(null);
        setSessionTitle(null);
        setMessages([]);
      }
    },
    [user, loadSessionMessages],
  );

  const handleNewChat = useCallback(() => {
    setActiveSessionId(null);
    setSessionTitle("New Conversation");
    setMessages([]);
  }, []);

  // Initialize: Start with a fresh/new chat session on app launch
  useEffect(() => {
    if (!user) return;

    handleNewChat();
  }, [user, handleNewChat]);

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    loadSessionMessages(sessionId);
  };

  const handleRefresh = useCallback(async () => {
    if (!user) return;

    setRefreshing(true);
    try {
      await refreshProfile();

      if (activeSessionId) {
        await loadSessionMessages(activeSessionId, { showLoading: false });
      }
    } finally {
      setRefreshing(false);
    }
  }, [
    user,
    activeSessionId,
    refreshProfile,
    loadSessionMessages,
  ]);

  const addMsg = (msg: ChatMessageItem) => {
    setMessages((prev) => [...prev, msg]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || !user) return;

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}

    // Check if the last message in history is a transfer confirmation card and user is confirming via text
    const lastMsg = messages[messages.length - 1];
    const isConfirmingPendingTransfer =
      lastMsg &&
      lastMsg.type === "transfer-confirmation" &&
      /^(yes|confirm|proceed|go ahead|send|pay|send it)$/i.test(text.trim());

    if (isConfirmingPendingTransfer) {
      setInputText("");
      handleInitiateTransferVerification(lastMsg);
      return;
    }

    console.log("[EXPO LOG][CHAT] User sending message:", text);

    setInputText("");
    const ts = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: "user",
      type: "text",
      content: text,
      created_at: new Date().toISOString(),
      timestamp: ts,
    };

    addMsg(userMsg);
    setIsTyping(true);

    try {
      let targetSessionId = activeSessionId;

      // ── 1. GUARANTEE CHAT SESSION CREATION ON CLIENT ──────────────────────
      if (!targetSessionId) {
        const generatedTitle =
          text.length > 36 ? `${text.slice(0, 36)}...` : text;
        console.log("[EXPO LOG][SUPABASE] Creating new chat session row for user:", user.id);
        const { data: newSession, error: sessionErr } = await supabase
          .from("chat_sessions")
          .insert({
            user_id: user.id,
            title: generatedTitle,
            preview: text.slice(0, 100),
            tags: ["Active"],
          })
          .select("id, title")
          .single();

        if (newSession) {
          console.log("[EXPO LOG][SUPABASE] Created chat session with id:", newSession.id);
          targetSessionId = newSession.id;
          setActiveSessionId(newSession.id);
          setSessionTitle(newSession.title);
        } else if (sessionErr) {
          console.error("[EXPO LOG][SUPABASE] Client session creation error:", sessionErr);
        }
      }

      // ── 2. SAVE USER MESSAGE WITH VALID SESSION_ID ──────────────────────
      if (targetSessionId) {
        console.log("[EXPO LOG][SUPABASE] Inserting user message into ai_messages, session_id:", targetSessionId);
        await supabase.from("ai_messages").insert({
          user_id: user.id,
          session_id: targetSessionId,
          role: "user",
          type: "text",
          content: text,
        });
      }

      // ── 3. CALL SUPABASE EDGE FUNCTION `ask-ai` ─────────────────────────
      console.log("[EXPO LOG][EDGE_FUNCTION] Invoking ask-ai edge function for message:", text);
      const { data, error } = await supabase.functions.invoke("ask-ai", {
        body: {
          session_id: targetSessionId,
          message: text,
        },
      });

      setIsTyping(false);

      if (error || !data?.success) {
        console.error("[EXPO LOG][EDGE_FUNCTION] Error from ask-ai edge function:", error || data);
        const fallbackAiMsg =
          data?.error ||
          error?.message ||
          "I'm having trouble connecting to AI right now. Please try again.";

        // Save fallback assistant response with session_id
        if (targetSessionId) {
          await supabase.from("ai_messages").insert({
            user_id: user.id,
            session_id: targetSessionId,
            role: "assistant",
            type: "text",
            content: fallbackAiMsg,
          });
        }

        addMsg({
          id: `a-${Date.now()}`,
          role: "assistant",
          type: "text",
          content: fallbackAiMsg,
          created_at: new Date().toISOString(),
          timestamp: ts,
        });
      } else {
        console.log("[EXPO LOG][EDGE_FUNCTION] ask-ai edge function succeeded:", { type: data.type, session_id: data.session_id });
        if (data.session_id && data.session_id !== activeSessionId) {
          setActiveSessionId(data.session_id);
          targetSessionId = data.session_id;
        }
        if (data.session_title) {
          setSessionTitle(data.session_title);
        }

        // Save assistant message if not already saved by edge function
        if (targetSessionId) {
          const { data: existingAssistantMsg } = await supabase
            .from("ai_messages")
            .select("id")
            .eq("session_id", targetSessionId)
            .eq("role", "assistant")
            .eq("content", data.message)
            .maybeSingle();

          if (!existingAssistantMsg) {
            await supabase.from("ai_messages").insert({
              user_id: user.id,
              session_id: targetSessionId,
              role: "assistant",
              type: data.type || "text",
              content: data.message,
              data: data.data || null,
            });
          }

          // Update session preview & updated_at
          await supabase
            .from("chat_sessions")
            .update({
              updated_at: new Date().toISOString(),
              preview: data.message.slice(0, 100),
            })
            .eq("id", targetSessionId);
        }

        addMsg({
          id: `a-${Date.now()}`,
          role: "assistant",
          type: data.type || "text",
          content: data.message,
          data: data.data || null,
          created_at: new Date().toISOString(),
          timestamp: ts,
        });

        // Refresh profile balance & check biometrics prompt after a transfer result
        if (data.type === "transfer-result") {
          refreshProfile();
          if (data.data?.status !== "failed") {
            checkBiometricSetupPrompt();
          }
        }
      }
    } catch (e: any) {
      setIsTyping(false);
      addMsg({
        id: `a-${Date.now()}`,
        role: "assistant",
        type: "text",
        content: "Connection error. Please check your network and try again.",
        created_at: new Date().toISOString(),
        timestamp: ts,
      });
    }
  }, [inputText, activeSessionId, user]);

  // Programmatic send for confirmation/cancel button presses
  const sendDirectMessage = useCallback(
    (text: string, confirmationMsgId?: string, transferData?: any) => {
      // Request-level guard: If confirmation is already in-flight or confirmed, reject immediately
      if (confirmationMsgId) {
        if (
          pendingConfirmationsRef.current.has(confirmationMsgId) ||
          confirmedTransfersRef.current.has(confirmationMsgId)
        ) {
          return;
        }
        setPendingConfirmations((prev) => new Set(prev).add(confirmationMsgId));
        setFailedTransfers((prev) => {
          const next = new Set(prev);
          next.delete(confirmationMsgId);
          return next;
        });
      }

      setInputText(text);
      // Delay slightly so state updates, then trigger send
      setTimeout(() => {
        setInputText("");
        const ts = new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        const userMsg: ChatMessageItem = {
          id: `u-${Date.now()}`,
          role: "user",
          type: "text",
          content: text,
          created_at: new Date().toISOString(),
          timestamp: ts,
        };
        addMsg(userMsg);
        setIsTyping(true);

        (async () => {
          try {
            let targetSessionId = activeSessionId;
            if (targetSessionId) {
              await supabase.from("ai_messages").insert({
                user_id: user!.id,
                session_id: targetSessionId,
                role: "user",
                type: "text",
                content: text,
              });
            }

            const { data, error } = await supabase.functions.invoke("ask-ai", {
              body: {
                session_id: targetSessionId,
                message: text,
                transfer_data: transferData || undefined,
                pin: transferData?.pin,
              },
            });

            setIsTyping(false);

            if (error || !data?.success) {
              if (confirmationMsgId) {
                setFailedTransfers((prev) =>
                  new Set(prev).add(confirmationMsgId),
                );
                setPendingConfirmations((prev) => {
                  const next = new Set(prev);
                  next.delete(confirmationMsgId);
                  return next;
                });
              }
              addMsg({
                id: `a-${Date.now()}`,
                role: "assistant",
                type: "text",
                content:
                  data?.error || error?.message || "Something went wrong.",
                created_at: new Date().toISOString(),
                timestamp: ts,
              });
            } else {
              if (confirmationMsgId) {
                const isActualSuccess = data.type === "transfer-result" && data.data?.status !== "failed";
                if (isActualSuccess) {
                  setConfirmedTransfers((prev) =>
                    new Set(prev).add(confirmationMsgId),
                  );
                } else {
                  setFailedTransfers((prev) =>
                    new Set(prev).add(confirmationMsgId),
                  );
                }
                setPendingConfirmations((prev) => {
                  const next = new Set(prev);
                  next.delete(confirmationMsgId);
                  return next;
                });
              }

              if (data.session_id && data.session_id !== activeSessionId) {
                setActiveSessionId(data.session_id);
              }
              addMsg({
                id: `a-${Date.now()}`,
                role: "assistant",
                type: data.type || "text",
                content: data.message,
                data: data.data || null,
                created_at: new Date().toISOString(),
                timestamp: ts,
              });
              // Refresh profile balance & check biometrics prompt after transfer
              if (data.type === "transfer-result") {
                refreshProfile();
                if (data.data?.status !== "failed") {
                  checkBiometricSetupPrompt();
                }
              }
            }
          } catch {
            setIsTyping(false);
            if (confirmationMsgId) {
              setFailedTransfers((prev) => new Set(prev).add(confirmationMsgId));
              setPendingConfirmations((prev) => {
                const next = new Set(prev);
                next.delete(confirmationMsgId);
                return next;
              });
            }
            addMsg({
              id: `a-${Date.now()}`,
              role: "assistant",
              type: "text",
              content: "Connection error. Please try again.",
              created_at: new Date().toISOString(),
              timestamp: ts,
            });
          }
        })();
      }, 50);
    },
    [activeSessionId, user, refreshProfile, checkBiometricSetupPrompt],
  );

  const handleSendAudio = useCallback(
    async (audioData: {
      base64: string;
      mimeType: string;
      durationMs: number;
      uri: string;
    }) => {
      if (!user) {
        console.warn("[EXPO LOG][CHAT] Cannot send voice transfer: user is not loaded");
        return;
      }

      const ts = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      const userMsgId = `u-${Date.now()}`;
      const userMsg: ChatMessageItem = {
        id: userMsgId,
        role: "user",
        type: "voice",
        content: "🎙️ Voice Transfer",
        data: {
          is_voice: true,
          audio_uri: audioData.uri,
          duration: audioData.durationMs,
        },
        created_at: new Date().toISOString(),
        timestamp: ts,
      };

      addMsg(userMsg);
      setIsTyping(true);

      try {
        let targetSessionId = activeSessionId;

        // 1. Ensure chat session exists
        if (!targetSessionId) {
          const { data: newSession } = await supabase
            .from("chat_sessions")
            .insert({
              user_id: user.id,
              title: "Voice Transfer",
              preview: "🎙️ Voice Transfer",
              tags: ["Active"],
            })
            .select("id, title")
            .single();

          if (newSession) {
            targetSessionId = newSession.id;
            setActiveSessionId(newSession.id);
            setSessionTitle(newSession.title);
          }
        }

        // 2. Call ask-ai Edge Function with audio payload
        console.log("[EXPO LOG][EDGE_FUNCTION] Invoking ask-ai with direct audio base64 payload");
        const { data, error } = await supabase.functions.invoke("ask-ai", {
          body: {
            session_id: targetSessionId,
            audio: {
              base64: audioData.base64,
              mimeType: audioData.mimeType,
              durationMs: audioData.durationMs,
            },
          },
        });

        setIsTyping(false);

        if (error || !data?.success) {
          console.error("[EXPO LOG][EDGE_FUNCTION] Error from ask-ai audio:", error || data);
          const fallbackAiMsg =
            data?.error ||
            error?.message ||
            "I'm having trouble processing your voice transfer. Please try again.";

          addMsg({
            id: `a-${Date.now()}`,
            role: "assistant",
            type: "text",
            content: fallbackAiMsg,
            created_at: new Date().toISOString(),
            timestamp: ts,
          });
        } else {
          // Update user message bubble with transcription if available
          if (data.transcription) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === userMsgId
                  ? {
                      ...m,
                      content: data.transcription,
                      data: { ...m.data, transcription: data.transcription },
                    }
                  : m
              )
            );
          }

          if (data.session_title) {
            setSessionTitle(data.session_title);
          }

          const assistantMsg: ChatMessageItem = {
            id: `a-${Date.now()}`,
            role: "assistant",
            type: data.type || "text",
            content: data.message,
            data: data.data,
            created_at: new Date().toISOString(),
            timestamp: ts,
          };

          addMsg(assistantMsg);

          // Handle automatic transfer verification if action is initiate_transfer
          if (data.type === "transfer-result" && data.data && data.data.account_number) {
            handleInitiateTransferVerification(assistantMsg);
          }
        }
      } catch (err: any) {
        setIsTyping(false);
        console.error("[EXPO LOG][CHAT] Exception in handleSendAudio:", err);
      }
    },
    [user, activeSessionId, addMsg, handleInitiateTransferVerification]
  );

  const handleVerificationSuccess = useCallback((verifiedPin?: string) => {
    setVerificationModalVisible(false);
    if (verifyingTransferData) {
      const msgId = verifyingTransferData.confirmationMsgId;
      const transferPayload = {
        ...verifyingTransferData.data,
        pin: verifiedPin,
      };
      setVerifyingTransferData(null);

      const userText =
        transferPayload?.recipient_name && transferPayload?.amount
          ? `Send ₦${Number(transferPayload.amount).toLocaleString("en-NG")} to ${transferPayload.recipient_name} at ${transferPayload.bank_name || "bank"}`
          : "Yes, confirm the transfer";

      sendDirectMessage(userText, msgId, transferPayload);
    }
  }, [verifyingTransferData, sendDirectMessage]);

  const handleImageProceedTransfer = useCallback(
    (data: {
      recipientName: string;
      amount: number;
      bankName: string;
      accountNumber: string;
      bankCode?: string;
    }) => {
      setImageResolutionModalVisible(false);

      if (data.amount > 0) {
        const { transferFee, stampDuty, totalFee } = calculateTransferFeeBreakdown(data.amount);
        const totalRequired = data.amount + totalFee;
        const userBalance = profile?.balance ?? 0;

        if (userBalance < totalRequired) {
          const shortfall = totalRequired - userBalance;
          const feePhrase = stampDuty > 0 ? `including the ₦${totalFee} fee & stamp duty` : `including the ₦${totalFee} fee`;
          const nameGreeting = profile?.first_name ? `Ah, ${profile.first_name}, ` : "Ah, ";

          setTimeout(() => {
            Alert.alert(
              "Insufficient Balance",
              `${nameGreeting}your balance isn't quite enough to send ₦${data.amount.toLocaleString("en-NG")} to ${data.recipientName}. You're short of ₦${shortfall.toLocaleString("en-NG", { minimumFractionDigits: 2 })} (${feePhrase}). Please fund your account to proceed.`,
              [{ text: "OK", style: "default" }]
            );
          }, 300);
          return;
        }

        const confirmationMsgId = `img-tx-${Date.now()}`;
        setVerifyingTransferData({
          confirmationMsgId,
          data: {
            recipient_name: data.recipientName,
            amount: data.amount,
            bank_name: data.bankName,
            account_number: data.accountNumber,
            bank_code: data.bankCode,
            fee: totalFee,
            total: totalRequired,
          },
        });
        setVerificationModalVisible(true);
      } else {
        // Feed into AI chat to ask for amount
        sendDirectMessage(
          `Transfer to ${data.recipientName} ${data.accountNumber} ${data.bankName}`
        );
      }
    },
    [profile?.balance, sendDirectMessage]
  );

  const handleImageSendToChat = useCallback(
    (text: string) => {
      setImageResolutionModalVisible(false);
      sendDirectMessage(text);
    },
    [sendDirectMessage]
  );

  const renderMessage = ({ item }: { item: ChatMessageItem }) => {
    if (item.role === "user") {
      if (item.type === "voice" || item.data?.is_voice) {
        return (
          <VoiceMessageBubble
            uri={item.data?.audio_uri}
            durationMs={item.data?.duration}
            transcription={
              item.data?.transcription ||
              (item.content !== "🎙️ Voice Transfer" && item.content !== "🎙️ Voice note"
                ? item.content
                : undefined)
            }
            timestamp={item.timestamp}
          />
        );
      }
      return (
        <UserBubble
          text={item.content}
          timestamp={item.timestamp}
          onCopy={handleCopyMessage}
        />
      );
    }

    if (item.type === "transfer-confirmation") {
      return (
        <TransferConfirmationBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          isProcessing={pendingConfirmations.has(item.id)}
          isConfirmed={confirmedTransfers.has(item.id)}
          isFailed={failedTransfers.has(item.id)}
          onConfirm={() => handleInitiateTransferVerification(item)}
          onCancel={() => sendDirectMessage("Cancel the transfer", item.id)}
          onCopy={handleCopyMessage}
        />
      );
    }

    if (item.type === "transfer-result") {
      return (
        <TransferResultBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          onCopy={handleCopyMessage}
        />
      );
    }

    if (item.type === "spending-insight") {
      return (
        <InsightBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          onCopy={handleCopyMessage}
        />
      );
    }

    if (item.type === "bank-selection") {
      return (
        <BankSelectionBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          allBanks={availableBanks}
          onSelectBank={(selectedBank) => {
            const amount = item.data?.amount ? `₦${item.data.amount.toLocaleString("en-NG")}` : "";
            const acc = item.data?.account_number || "";
            const msgText = acc
              ? `Transfer ${amount} to ${acc} at ${selectedBank}`.trim()
              : `The bank is ${selectedBank}`;
            sendDirectMessage(msgText);
          }}
          onCopy={handleCopyMessage}
        />
      );
    }

    if (
      item.type === "transaction-summary" ||
      item.type === "recipient-disambiguation"
    ) {
      return (
        <TransferBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          onCopy={handleCopyMessage}
        />
      );
    }

    return (
      <AIBubble
        text={item.content}
        timestamp={item.timestamp}
        onCopy={handleCopyMessage}
      />
    );
  };

  return (
    <View style={[main.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle={theme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <CopiedToast
        visible={copiedToastVisible}
        message="Copied!"
        onHide={() => setCopiedToastVisible(false)}
      />

      <ChatHeader
        balanceHidden={balanceHidden}
        toggleBalance={() => setBalanceHidden(!balanceHidden)}
        onOpenSidebar={() => setSidebarVisible(true)}
        onNewChat={handleNewChat}
        sessionTitle={sessionTitle}
      />

      <KeyboardAvoidingView
        style={main.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {isLoadingMessages ? (
          <View style={main.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={main.loadingText}>Loading conversation...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={main.listContent}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="on-drag"
            onLayout={() =>
              flatListRef.current?.scrollToEnd({ animated: false })
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
            ListEmptyComponent={
              <EmptyChatState
                onSelectPrompt={(promptText) => sendDirectMessage(promptText)}
                onOpenTour={() => openTour(0)}
              />
            }
            ListFooterComponent={
              isTyping ? (
                <View style={{ marginBottom: 8 }}>
                  <TypingIndicator />
                </View>
              ) : null
            }
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          />
        )}

        <View
          style={[
            main.composerWrap,
            { paddingBottom: Math.max(insets.bottom, 8) },
          ]}
        >
          <Composer
            value={inputText}
            onChangeText={setInputText}
            onSend={handleSend}
            onPressImage={handleOpenImagePicker}
            onSendAudio={handleSendAudio}
          />
        </View>
      </KeyboardAvoidingView>

      <Sidebar
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
      />

      <TransferVerificationModal
        visible={verificationModalVisible}
        transferData={
          verifyingTransferData?.data
            ? {
                recipientName: verifyingTransferData.data.recipient_name,
                amount: verifyingTransferData.data.amount,
                bankName: verifyingTransferData.data.bank_name,
                accountNumber: verifyingTransferData.data.account_number,
              }
            : null
        }
        onVerified={handleVerificationSuccess}
        onCancel={() => {
          setVerificationModalVisible(false);
          setVerifyingTransferData(null);
        }}
      />

      <BiometricSetupModal
        visible={biometricSetupModalVisible}
        biometricType={biometricType}
        onClose={() => setBiometricSetupModalVisible(false)}
      />

      <ImageActionSheet
        visible={imageActionSheetVisible}
        onClose={() => setImageActionSheetVisible(false)}
        onSelectCamera={handleSelectCamera}
        onSelectGallery={handleSelectGallery}
      />

      <ImageAccountResolutionModal
        visible={imageResolutionModalVisible}
        imageUri={selectedImageUri}
        imageBase64={selectedImageBase64}
        mimeType={selectedImageMimeType}
        onClose={() => {
          setImageResolutionModalVisible(false);
          setSelectedImageUri(null);
          setSelectedImageBase64(null);
        }}
        onRetake={() => {
          setImageResolutionModalVisible(false);
          setImageActionSheetVisible(true);
        }}
        onProceedTransfer={handleImageProceedTransfer}
        onSendToChat={handleImageSendToChat}
      />

      <VoiceRecordingSheet
        visible={voiceSheetVisible}
        onClose={() => setVoiceSheetVisible(false)}
        onSendAudio={handleSendAudio}
      />

      <ProductTourModal
        visible={isTourVisible}
        initialStep={activeStep}
        onClose={(completed) => closeTour(completed)}
        onTryPrompt={(prompt) => {
          sendDirectMessage(prompt);
        }}
      />
    </View>
  );
}

