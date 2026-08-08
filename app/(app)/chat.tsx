import Sidebar from "@/components/sidebar";
import { Colors } from "@/constants/colors";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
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
  const [copied, setCopied] = useState(false);

  const balance = profile?.balance ?? 0;
  const accountNumber = profile?.account_number || "Pending...";
  const bankName = profile?.bank_name || "Easi Bank";
  const initials =
    `${profile?.first_name?.[0] || "E"}${profile?.last_name?.[0] || "A"}`.toUpperCase();

  const fmt = (n: number) =>
    `₦${n.toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;

  const handleCopy = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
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
  );
}

const hdr = StyleSheet.create({
  wrapper: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.bg,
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
    backgroundColor: Colors.textPrimary,
  },
  centre: { flex: 1, alignItems: "center" },
  balLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  balRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  balAmount: {
    fontSize: 16,
    fontWeight: "800",
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
  right: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  newChatBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primarySurface,
    justifyContent: "center",
    alignItems: "center",
  },
  accPill: {
    backgroundColor: Colors.bgSurface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: "flex-end",
  },
  accNum: { fontSize: 10, fontWeight: "700", color: Colors.textPrimary },
  accBank: { fontSize: 9, color: Colors.textMuted, marginTop: 1 },
});

// ─────────────────────────────────────────────
// USER BUBBLE
// ─────────────────────────────────────────────
function UserBubble({ text, timestamp }: { text: string; timestamp: string }) {
  return (
    <View style={bbl.userOuter}>
      <View style={bbl.userBubble}>
        <Text style={bbl.userText}>{text}</Text>
      </View>
      <Text style={bbl.ts}>{timestamp}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────
// AI BUBBLE
// ─────────────────────────────────────────────
function AIBubble({ text, timestamp }: { text: string; timestamp: string }) {
  return (
    <View style={bbl.aiOuter}>
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={bbl.aiBubble}>
          <Text style={bbl.aiText}>{text}</Text>
        </View>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function InsightBubble({
  text,
  timestamp,
  data,
}: {
  text: string;
  timestamp: string;
  data?: any;
}) {
  const summary = data?.summary ?? text;
  return (
    <View style={bbl.aiOuter}>
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[bbl.aiBubble, bbl.cardBubble]}>
          <Text style={bbl.cardTitle}>
            {data?.category ?? "Spending Insight"}
          </Text>
          <Text style={bbl.aiText}>{summary}</Text>
          {typeof data?.total === "number" ? (
            <Text style={bbl.cardMeta}>
              Total: ₦{data.total.toLocaleString("en-NG")}
            </Text>
          ) : null}
        </View>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function TransferBubble({
  text,
  timestamp,
  data,
}: {
  text: string;
  timestamp: string;
  data?: any;
}) {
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
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[bbl.aiBubble, bbl.cardBubble]}>
          <Text style={bbl.cardTitle}>Transfer Summary</Text>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardMeta}>{accountNumber}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {fee ? <Text style={bbl.cardMeta}>Fee: {fee}</Text> : null}
          <Text style={[bbl.aiText, { marginTop: 8 }]}>{text}</Text>
        </View>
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
}: {
  text: string;
  timestamp: string;
  data?: any;
  onConfirm: () => void;
  onCancel: () => void;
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

  return (
    <View style={bbl.aiOuter}>
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[bbl.aiBubble, bbl.cardBubble, { borderColor: Colors.primary }]}>
          <Text style={bbl.cardTitle}>Confirm Transfer</Text>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardMeta}>{accountNumber}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {fee ? <Text style={bbl.cardMeta}>Fee: {fee}</Text> : null}
          {total ? <Text style={[bbl.cardMeta, { fontWeight: "700", color: Colors.textPrimary }]}>Total: {total}</Text> : null}

          <View style={confirmStyles.btnRow}>
            <TouchableOpacity
              style={confirmStyles.cancelBtn}
              onPress={onCancel}
              activeOpacity={0.7}
            >
              <Ionicons name="close-circle-outline" size={16} color={Colors.textMuted} />
              <Text style={confirmStyles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={confirmStyles.confirmBtn}
              onPress={onConfirm}
              activeOpacity={0.7}
            >
              <Ionicons name="checkmark-circle-outline" size={16} color={Colors.white} />
              <Text style={confirmStyles.confirmText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

function TransferResultBubble({
  text,
  timestamp,
  data,
}: {
  text: string;
  timestamp: string;
  data?: any;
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

  return (
    <View style={bbl.aiOuter}>
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[bbl.aiBubble, bbl.cardBubble, { borderColor: isSuccess ? "#00E5A0" : "#FF4D6D" }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <Ionicons
              name={isSuccess ? "checkmark-circle" : "close-circle"}
              size={20}
              color={isSuccess ? "#00E5A0" : "#FF4D6D"}
            />
            <Text style={[bbl.cardTitle, { marginBottom: 0, color: isSuccess ? "#00E5A0" : "#FF4D6D" }]}>
              {isSuccess ? "Transfer Sent" : "Transfer Failed"}
            </Text>
          </View>
          <Text style={bbl.cardLine}>{recipient}</Text>
          <Text style={bbl.cardMeta}>{bank}</Text>
          <Text style={bbl.cardAmount}>{amount}</Text>
          {reference ? <Text style={bbl.cardMeta}>Ref: {reference}</Text> : null}
          {balanceAfter ? <Text style={[bbl.cardMeta, { marginTop: 4 }]}>New Balance: {balanceAfter}</Text> : null}
          <Text style={[bbl.aiText, { marginTop: 8 }]}>{text}</Text>
        </View>
        <Text style={[bbl.ts, { marginLeft: 2 }]}>{timestamp}</Text>
      </View>
    </View>
  );
}

const confirmStyles = StyleSheet.create({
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
    borderColor: Colors.border,
    backgroundColor: Colors.bgSurface,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.textMuted,
  },
  confirmBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  confirmText: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.white,
  },
});

const bbl = StyleSheet.create({
  userOuter: { alignItems: "flex-end", paddingHorizontal: 16, marginBottom: 2 },
  userBubble: {
    maxWidth: width * 0.74,
    backgroundColor: Colors.primary,
    borderRadius: 20,
    borderBottomRightRadius: 5,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  userText: {
    color: Colors.white,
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
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  aiMarkText: { fontSize: 12, fontWeight: "800", color: Colors.accent },
  aiBubble: {
    maxWidth: width * 0.74,
    backgroundColor: Colors.bgMuted,
    borderRadius: 20,
    borderBottomLeftRadius: 5,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  cardBubble: {
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
  },
  aiText: {
    color: Colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "400",
  },
  cardTitle: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  cardLine: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 2,
  },
  cardMeta: {
    color: Colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  cardAmount: {
    color: Colors.primary,
    fontSize: 18,
    fontWeight: "800",
    marginTop: 8,
  },
  ts: { fontSize: 10, color: Colors.textMuted, marginTop: 4 },
});

// ─────────────────────────────────────────────
// TYPING INDICATOR
// ─────────────────────────────────────────────
function TypingIndicator() {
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
      <View style={bbl.aiMark}>
        <Text style={bbl.aiMarkText}>E</Text>
      </View>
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

const typ = StyleSheet.create({
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.textMuted,
  },
});

// ─────────────────────────────────────────────
// COMPOSER
// ─────────────────────────────────────────────
function Composer({
  value,
  onChangeText,
  onSend,
}: {
  value: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const hasText = value.trim().length > 0;

  return (
    <View style={cmp.outer}>
      <View style={[cmp.row, focused && cmp.rowFocused]}>
        <TouchableOpacity style={cmp.iconBtn}>
          <Ionicons name="camera-outline" size={20} color={Colors.textMuted} />
        </TouchableOpacity>
        <TextInput
          style={cmp.input}
          value={value}
          onChangeText={onChangeText}
          placeholder="Send money, ask anything…"
          placeholderTextColor={Colors.textMuted}
          multiline
          maxLength={400}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        <TouchableOpacity style={cmp.iconBtn}>
          <Ionicons name="mic-outline" size={20} color={Colors.textMuted} />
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
            color={hasText ? Colors.white : Colors.textMuted}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const cmp = StyleSheet.create({
  outer: { paddingHorizontal: 12, paddingVertical: 8 },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: Colors.bgInput,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 2,
  },
  rowFocused: { borderColor: Colors.primary },
  iconBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: "500",
    maxHeight: 100,
    paddingVertical: 6,
    lineHeight: 21,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.bgSurface,
    justifyContent: "center",
    alignItems: "center",
  },
  sendBtnActive: { backgroundColor: Colors.primary },
});

// ─────────────────────────────────────────────
// MAIN SCREEN
// ─────────────────────────────────────────────
export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { user, profile, refreshProfile } = useAuth();

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(false);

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

  // Load active session messages from Supabase
  const loadSessionMessages = useCallback(
    async (sessionId: string, options?: { showLoading?: boolean }) => {
      if (!user) return;
      const showLoading = options?.showLoading ?? true;
      if (showLoading) setIsLoadingMessages(true);

      // Fetch session details
      const { data: sessionData } = await supabase
        .from("chat_sessions")
        .select("title")
        .eq("id", sessionId)
        .single();

      if (sessionData) {
        setSessionTitle(sessionData.title);
      }

      // Fetch messages for this session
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
      } else {
        setMessages([getWelcomeMessage()]);
      }

      if (showLoading) setIsLoadingMessages(false);
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: true }),
        150,
      );
    },
    [user, getWelcomeMessage],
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
        setMessages([getWelcomeMessage()]);
      }
    },
    [user, getWelcomeMessage, loadSessionMessages],
  );

  // Initialize: Load latest chat session if available
  useEffect(() => {
    if (!user) return;

    loadLatestSession();
  }, [user, loadLatestSession]);

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    loadSessionMessages(sessionId);
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setSessionTitle("New Conversation");
    setMessages([getWelcomeMessage()]);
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
          targetSessionId = newSession.id;
          setActiveSessionId(newSession.id);
          setSessionTitle(newSession.title);
        } else if (sessionErr) {
          console.error("Client session creation error:", sessionErr);
        }
      }

      // ── 2. SAVE USER MESSAGE WITH VALID SESSION_ID ──────────────────────
      if (targetSessionId) {
        await supabase.from("ai_messages").insert({
          user_id: user.id,
          session_id: targetSessionId,
          role: "user",
          type: "text",
          content: text,
        });
      }

      // ── 3. CALL SUPABASE EDGE FUNCTION `ask-ai` ─────────────────────────
      const { data, error } = await supabase.functions.invoke("ask-ai", {
        body: {
          session_id: targetSessionId,
          message: text,
        },
      });

      setIsTyping(false);

      if (error || !data?.success) {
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

        // Refresh profile balance after a transfer result
        if (data.type === "transfer-result") {
          refreshProfile();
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
    (text: string) => {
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
              addMsg({
                id: `a-${Date.now()}`,
                role: "assistant",
                type: "text",
                content: data?.error || error?.message || "Something went wrong.",
                created_at: new Date().toISOString(),
                timestamp: ts,
              });
            } else {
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
              // Refresh profile balance after transfer
              if (data.type === "transfer-result") {
                refreshProfile();
              }
            }
          } catch {
            setIsTyping(false);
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
    [activeSessionId, user, refreshProfile],
  );

  const renderMessage = ({ item }: { item: ChatMessageItem }) => {
    if (item.role === "user") {
      return <UserBubble text={item.content} timestamp={item.timestamp} />;
    }

    if (item.type === "transfer-confirmation") {
      return (
        <TransferConfirmationBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
          onConfirm={() => sendDirectMessage("Yes, confirm the transfer")}
          onCancel={() => sendDirectMessage("Cancel the transfer")}
        />
      );
    }

    if (item.type === "transfer-result") {
      return (
        <TransferResultBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
        />
      );
    }

    if (item.type === "spending-insight") {
      return (
        <InsightBubble
          text={item.content}
          timestamp={item.timestamp}
          data={item.data}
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
        />
      );
    }

    return <AIBubble text={item.content} timestamp={item.timestamp} />;
  };

  return (
    <View style={[main.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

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
            <ActivityIndicator size="small" color={Colors.primary} />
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
                tintColor={Colors.primary}
                colors={[Colors.primary]}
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
    </View>
  );
}

const main = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  flex: { flex: 1 },
  listContent: { paddingTop: 16, paddingBottom: 8 },
  composerWrap: { backgroundColor: Colors.bg },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  loadingText: { fontSize: 13, color: Colors.textMuted },
});
