import Sidebar from "@/components/sidebar";
import AppLogo from "@/components/ui/app-logo";
import CopiedToast from "@/components/ui/copied-toast";
import TransferVerificationModal from "@/components/transfer-verification-modal";
import BiometricSetupModal from "@/components/biometric-setup-modal";
import { Colors } from "@/constants/colors";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import { supabase } from "@/lib/supabase";
import { checkBiometricSupport, isBiometricLoginEnabled } from "@/lib/biometrics";
import { CacheRepository } from "@/lib/repositories/cache-repository";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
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

  // We can also toggle the drawer programmatically
  const toggleDrawer = () => {
    const nextState = !isExpandedRef.current;
    isExpandedRef.current = nextState;
    setIsExpanded(nextState);
    Animated.spring(panY, {
      toValue: nextState ? 265 : 0,
      useNativeDriver: false,
      friction: 8,
      tension: 40,
    }).start();
  };

  // Configure PanResponder for drag to expand
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Capture only vertical drag movements
        return Math.abs(gestureState.dy) > 5;
      },
      onPanResponderMove: (_, gestureState) => {
        const startVal = isExpandedRef.current ? 265 : 0;
        let target = startVal + gestureState.dy;
        if (target < 0) target = 0;
        if (target > 265) target = 265;
        panY.setValue(target);
      },
      onPanResponderRelease: (_, gestureState) => {
        const startVal = isExpandedRef.current ? 265 : 0;
        const finalVal = startVal + gestureState.dy;
        
        let shouldOpen = isExpandedRef.current;
        if (gestureState.dy > 50 || gestureState.vy > 0.5) {
          shouldOpen = true;
        } else if (gestureState.dy < -50 || gestureState.vy < -0.5) {
          shouldOpen = false;
        } else {
          shouldOpen = finalVal > 130;
        }

        isExpandedRef.current = shouldOpen;
        setIsExpanded(shouldOpen);
        
        Animated.spring(panY, {
          toValue: shouldOpen ? 265 : 0,
          useNativeDriver: false,
          friction: 8,
          tension: 40,
        }).start();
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
              color={Colors.textMuted}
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
            <Ionicons name="create-outline" size={18} color={Colors.primary} />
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
      <Animated.View style={[hdr.drawer, { height: panY }]}>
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
                <Ionicons name="copy-outline" size={13} color={Colors.accent} />
                <Text style={hdr.cardCopyText}>{copiedCard ? "Copied" : "Copy"}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Action Row */}
          <View style={hdr.actionRow}>
            <Text style={hdr.limitText}>{limitText}</Text>
            <TouchableOpacity style={hdr.shareBtn} onPress={handleCopyDetails} activeOpacity={0.7}>
              <Ionicons name="copy-outline" size={13} color={Colors.primary} />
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
            color={Colors.textMuted} 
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
      ? `₦${data.fee.toLocaleString("en-NG")}`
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
  const recipient = data?.recipient_name ?? "Recipient";
  const bank = data?.bank_name ?? "Bank";
  const accountNumber = data?.account_number ?? "Pending";
  const amount =
    typeof data?.amount === "number"
      ? `₦${data.amount.toLocaleString("en-NG")}`
      : "Amount pending";
  const fee =
    typeof data?.fee === "number"
      ? `₦${data.fee.toFixed(2)}`
      : null;
  const total =
    typeof data?.total === "number"
      ? `₦${data.total.toLocaleString("en-NG")}`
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
            { borderColor: isConfirmed ? "#00E5A0" : colors.primary },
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
                  <ActivityIndicator size="small" color={Colors.white} />
                  <Text style={confirmStyles.confirmText}>Processing...</Text>
                </>
              ) : isConfirmed ? (
                <>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={Colors.white}
                  />
                  <Text style={confirmStyles.confirmText}>Confirmed</Text>
                </>
              ) : (
                <>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={Colors.white}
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
  onSelectBank,
  onCopy,
}: {
  text: string;
  timestamp: string;
  data?: any;
  onSelectBank: (bankName: string) => void;
  onCopy?: (text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const { colors } = useTheme();
  const bankSelStyles = React.useMemo(() => getBankSelStyles(colors), [colors]);
  const bbl = React.useMemo(() => getBbl(colors), [colors]);

  const attemptedBank = data?.attempted_bank || data?.bank_name || "";
  const bankList = data?.popular_banks || POPULAR_BANKS;

  const filteredBanks = bankList.filter((b: any) =>
    b.name.toLowerCase().includes(search.toLowerCase())
  );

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
          style={[bbl.aiBubble, bbl.cardBubble, { borderColor: Colors.primary }]}
        >
          {/* Header with accent stripe */}
          <View style={bankSelStyles.header}>
            <View style={bankSelStyles.headerAccent} />
            <View style={bankSelStyles.headerContent}>
              <View style={bankSelStyles.headerIconWrap}>
                <Ionicons
                  name={selected ? "checkmark-circle" : "business"}
                  size={16}
                  color={Colors.white}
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
                  <Ionicons name="search" size={15} color={Colors.primary} />
                </View>
                <TextInput
                  style={bankSelStyles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search banks..."
                  placeholderTextColor={Colors.textMuted}
                />
                {search.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSearch("")}
                    style={bankSelStyles.clearBtn}
                  >
                    <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Section label */}
              <View style={bankSelStyles.sectionRow}>
                <Ionicons name="star" size={11} color={Colors.accentDark} />
                <Text style={bankSelStyles.sectionLabel}>
                  {search ? `Results (${filteredBanks.length})` : "Popular Banks"}
                </Text>
              </View>

              {/* 2-Column Card Grid */}
              {filteredBanks.length > 0 ? (
                <View style={bankSelStyles.grid}>
                  {filteredBanks.map((bank: any) => {
                    const initials = getBankInitials(bank.name);
                    return (
                      <TouchableOpacity
                        key={bank.name}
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
                    color={Colors.textMuted}
                  />
                  <Text style={bankSelStyles.emptyText}>
                    {`No bank found for "${search}"`}
                  </Text>
                  <Text style={bankSelStyles.emptyHint}>
                    Try a different spelling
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
                      <Ionicons name="checkmark" size={14} color={Colors.primary} />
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
}: {
  value: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
}) {
  const { colors } = useTheme();
  const cmp = React.useMemo(() => getCmp(colors), [colors]);

  const [focused, setFocused] = useState(false);
  const hasText = value.trim().length > 0;
  const animatedPlaceholder = useAnimatedPlaceholder(!value && !focused);

  return (
    <View style={cmp.outer}>
      <View style={[cmp.row, focused && cmp.rowFocused]}>
        <TouchableOpacity style={cmp.iconBtn}>
          <Ionicons name="camera-outline" size={20} color={colors.textMuted} />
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
        <TouchableOpacity style={cmp.iconBtn}>
          <Ionicons name="mic-outline" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[cmp.sendBtn, hasText && cmp.sendBtnActive]}
          onPress={onSend}
          disabled={!hasText}
          activeOpacity={0.8}
        >
          <Ionicons
            name="arrow-up"
            size={18}
            color={hasText ? colors.white : colors.textMuted}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function getCmp(colors: any) {
  return StyleSheet.create({
    outer: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.bg },
    row: {
      flexDirection: "row",
      alignItems: "flex-end",
      backgroundColor: colors.bgInput,
      borderRadius: 100,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingHorizontal: 8,
      paddingVertical: 6,
      gap: 2,
    },
    rowFocused: { borderColor: colors.primary },
    iconBtn: {
      width: 36,
      height: 36,
      justifyContent: "center",
      alignItems: "center",
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: "500",
      maxHeight: 100,
      paddingVertical: 6,
      lineHeight: 21,
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.bgSurface,
      justifyContent: "center",
      alignItems: "center",
    },
    sendBtnActive: { backgroundColor: colors.primary },
  });
}

function getMain(colors: any) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1 },
    listContent: { paddingTop: 16, paddingBottom: 8 },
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

  // Verification & Biometrics setup modal state
  const [verifyingTransferData, setVerifyingTransferData] = useState<{
    confirmationMsgId: string;
    data: any;
  } | null>(null);
  const [verificationModalVisible, setVerificationModalVisible] = useState(false);
  const [biometricSetupModalVisible, setBiometricSetupModalVisible] = useState(false);
  const [biometricType, setBiometricType] = useState('Face ID');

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
    setVerifyingTransferData({
      confirmationMsgId: item.id,
      data: item.data,
    });
    setVerificationModalVisible(true);
  }, []);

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
      } else {
        await loadLatestSession({ showLoading: false });
      }
    } finally {
      setRefreshing(false);
    }
  }, [
    user,
    activeSessionId,
    refreshProfile,
    loadLatestSession,
    loadSessionMessages,
  ]);

  const addMsg = (msg: ChatMessageItem) => {
    setMessages((prev) => [...prev, msg]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || !user) return;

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
    (text: string, confirmationMsgId?: string) => {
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
              body: { session_id: targetSessionId, message: text },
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
                setConfirmedTransfers((prev) =>
                  new Set(prev).add(confirmationMsgId),
                );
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

  const handleVerificationSuccess = useCallback(() => {
    setVerificationModalVisible(false);
    if (verifyingTransferData?.confirmationMsgId) {
      const msgId = verifyingTransferData.confirmationMsgId;
      setVerifyingTransferData(null);
      sendDirectMessage("Yes, confirm the transfer", msgId);
    }
  }, [verifyingTransferData, sendDirectMessage]);

  const renderMessage = ({ item }: { item: ChatMessageItem }) => {
    if (item.role === "user") {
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
    </View>
  );
}

