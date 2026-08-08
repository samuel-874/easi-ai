import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { clearBiometricCredentials } from '@/lib/biometrics';

const { width } = Dimensions.get('window');
const SIDEBAR_WIDTH = width * 0.84;

type Tab = 'chat' | 'transactions';

export interface ChatSessionRow {
  id: string;
  title: string;
  preview: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface TransactionRow {
  id: string;
  user_id: string;
  type: 'debit' | 'credit';
  name: string;
  bank: string;
  account_number: string | null;
  amount: number;
  category: string;
  category_icon: string;
  category_color: string;
  date: string;
  date_iso: string;
  reference: string;
  narration: string;
  balance_after: number;
  status: string;
  fee: number | null;
  created_at?: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  activeSessionId?: string | null;
  onSelectSession?: (sessionId: string) => void;
  onNewChat?: () => void;
}

export default function Sidebar({
  visible,
  onClose,
  activeSessionId,
  onSelectSession,
  onNewChat,
}: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, signOut } = useAuth();

  const slideX = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('transactions');

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.spring(slideX, { toValue: 0, useNativeDriver: true, damping: 24, stiffness: 200, mass: 0.8 }),
        Animated.timing(overlayOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(slideX, { toValue: -SIDEBAR_WIDTH, useNativeDriver: true, damping: 24, stiffness: 220 }),
        Animated.timing(overlayOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  if (!mounted && !visible) return null;

  const fullName = profile ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() : 'User';
  const initials = profile ? `${profile.first_name?.[0] || 'E'}${profile.last_name?.[0] || 'A'}`.toUpperCase() : 'EA';
  const balance = profile?.balance ?? 0;
  const accountNumber = profile?.account_number || 'Pending...';
  const bankName = profile?.bank_name || 'Easi Bank';
  const tier = profile?.tier || 'Tier 1';

  const handleSignOut = async () => {
    onClose();
    await clearBiometricCredentials();
    await signOut();
    router.replace('/(auth)');
  };

  const goToTx = (txId: string) => {
    onClose();
    setTimeout(() => router.push(`/(app)/transaction/${txId}`), 280);
  };

  return (
    <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
      {/* Overlay */}
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
      </Animated.View>

      {/* Panel */}
      <Animated.View
        style={[styles.panel, { transform: [{ translateX: slideX }], paddingTop: insets.top }]}
      >
        {/* User header */}
        <View style={styles.userHeader}>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.userMeta}>
              <Text style={styles.userName}>{fullName}</Text>
              <Text style={styles.userSub}>{bankName} · {tier}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.balanceRow}>
            <View>
              <Text style={styles.balLabel}>Available balance</Text>
              <Text style={styles.balAmount}>
                ₦{balance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>
            </View>
            <View style={styles.acctPill}>
              <Text style={styles.acctNum}>{accountNumber}</Text>
              <Text style={styles.acctBank}>{bankName}</Text>
            </View>
          </View>
        </View>

        {/* Tab switcher */}
        <View style={styles.tabBar}>
          {(['chat', 'transactions'] as Tab[]).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
              activeOpacity={0.8}
            >
              <Ionicons
                name={tab === 'chat' ? 'chatbubble-ellipses-outline' : 'receipt-outline'}
                size={14}
                color={activeTab === tab ? Colors.white : Colors.textSecondary}
              />
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab === 'chat' ? 'Chat History' : 'Transactions'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Content */}
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {activeTab === 'chat' ? (
            <ChatTab
              userId={user?.id}
              activeSessionId={activeSessionId}
              onSelectSession={(sid) => {
                onClose();
                onSelectSession?.(sid);
              }}
              onNewChat={() => {
                onClose();
                onNewChat?.();
              }}
            />
          ) : (
            <TxTab userId={user?.id} onPress={goToTx} />
          )}
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.footerDivider} />
          {[
            { icon: 'settings-outline', label: 'Settings', danger: false },
            { icon: 'help-circle-outline', label: 'Help & Support', danger: false },
            { icon: 'log-out-outline', label: 'Sign Out', danger: true },
          ].map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.footerItem}
              onPress={() => {
                if (item.label === 'Sign Out') {
                  handleSignOut();
                }
              }}
            >
              <Ionicons name={item.icon as any} size={18} color={item.danger ? Colors.accentRed : Colors.textSecondary} />
              <Text style={[styles.footerLabel, item.danger && { color: Colors.accentRed }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// CHAT HISTORY TAB
// ──────────────────────────────────────────────────────────────────────────────
function ChatTab({
  userId,
  activeSessionId,
  onSelectSession,
  onNewChat,
}: {
  userId?: string;
  activeSessionId?: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
}) {
  const [sessions, setSessions] = useState<ChatSessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false });

    if (data) {
      setSessions(data as ChatSessionRow[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const tagColors: Record<string, string> = {
    Active: Colors.accentGreen, Transfer: Colors.primary, Insight: Colors.accentAmber,
    Credit: Colors.accentGreen, Bills: '#A855F7', Snap: '#06B6D4',
  };

  const formatTime = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <View>
      {/* New conversation button */}
      <TouchableOpacity style={list.newChatBtn} onPress={onNewChat} activeOpacity={0.8}>
        <Ionicons name="add-circle" size={20} color={Colors.primary} />
        <Text style={list.newChatBtnText}>New Conversation</Text>
      </TouchableOpacity>

      <Text style={list.section}>Recent Conversations</Text>

      {loading ? (
        <View style={list.emptyWrap}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={list.loadingText}>Loading conversations...</Text>
        </View>
      ) : sessions.length === 0 ? (
        <View style={list.emptyWrap}>
          <Ionicons name="chatbubbles-outline" size={32} color={Colors.textMuted} />
          <Text style={list.emptyTitle}>No conversations yet</Text>
          <Text style={list.emptySub}>Start a new chat to ask Easi anything about your finances.</Text>
        </View>
      ) : (
        sessions.map((s) => {
          const isActive = s.id === activeSessionId;
          const tags = s.tags && s.tags.length > 0 ? s.tags : ['Active'];
          return (
            <TouchableOpacity
              key={s.id}
              style={[list.chatItem, isActive && list.chatItemActive]}
              onPress={() => onSelectSession(s.id)}
              activeOpacity={0.75}
            >
              <View style={[list.activeDot, isActive && list.activeDotLit]} />
              <View style={list.chatBody}>
                <View style={list.chatTopRow}>
                  <Text style={list.chatTitle} numberOfLines={1}>
                    {s.title}
                  </Text>
                  <Text style={list.chatTime}>{formatTime(s.updated_at)}</Text>
                </View>
                <Text style={list.chatPreview} numberOfLines={2}>
                  {s.preview || 'No messages yet'}
                </Text>
                <View style={list.tagsRow}>
                  {tags.map((tag) => (
                    <View key={tag} style={[list.tag, { backgroundColor: (tagColors[tag] || Colors.primary) + '18' }]}>
                      <Text style={[list.tagText, { color: tagColors[tag] || Colors.primary }]}>{tag}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// TRANSACTIONS TAB
// ──────────────────────────────────────────────────────────────────────────────
function TxTab({
  userId,
  onPress,
}: {
  userId?: string;
  onPress: (txId: string) => void;
}) {
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTransactions = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('date_iso', { ascending: false });

    if (data) {
      setTransactions(data as TransactionRow[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // Group transactions by Date Label
  const groupTransactions = (txs: TransactionRow[]) => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const groups: { [key: string]: TransactionRow[] } = {
      Today: [],
      Yesterday: [],
      'This Week': [],
      Earlier: [],
    };

    txs.forEach((tx) => {
      const d = new Date(tx.date_iso);
      if (d.toDateString() === today.toDateString()) {
        groups['Today'].push(tx);
      } else if (d.toDateString() === yesterday.toDateString()) {
        groups['Yesterday'].push(tx);
      } else {
        const diffDays = Math.floor((today.getTime() - d.getTime()) / (1000 * 3600 * 24));
        if (diffDays <= 7) {
          groups['This Week'].push(tx);
        } else {
          groups['Earlier'].push(tx);
        }
      }
    });

    return Object.entries(groups).filter(([_, items]) => items.length > 0);
  };

  const grouped = groupTransactions(transactions);

  return (
    <View>
      <Text style={list.section}>Recent Transactions</Text>

      {loading ? (
        <View style={list.emptyWrap}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={list.loadingText}>Loading transactions...</Text>
        </View>
      ) : transactions.length === 0 ? (
        <View style={list.emptyWrap}>
          <Ionicons name="receipt-outline" size={32} color={Colors.textMuted} />
          <Text style={list.emptyTitle}>No transactions yet</Text>
          <Text style={list.emptySub}>Your deposits and transfers will appear here automatically.</Text>
        </View>
      ) : (
        grouped.map(([label, items]) => (
          <View key={label}>
            <Text style={list.subSection}>{label}</Text>
            {items.map((tx) => (
              <TouchableOpacity key={tx.id} style={list.txRow} onPress={() => onPress(tx.id)} activeOpacity={0.75}>
                <View style={[list.txIcon, { backgroundColor: (tx.category_color || Colors.primary) + '18' }]}>
                  <Ionicons name={(tx.category_icon as any) || 'swap-horizontal'} size={17} color={tx.category_color || Colors.primary} />
                </View>
                <View style={list.txInfo}>
                  <Text style={list.txName} numberOfLines={1}>{tx.name}</Text>
                  <Text style={list.txMeta}>{tx.category} · {tx.date ? tx.date.split(',')[0] : 'Transfer'}</Text>
                </View>
                <View style={list.txRight}>
                  <Text style={[list.txAmount, { color: tx.type === 'credit' ? Colors.accentGreen : Colors.textPrimary }]}>
                    {tx.type === 'credit' ? '+' : '−'}₦{tx.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </Text>
                  <View style={list.txStatus}>
                    <View style={[list.txDot, { backgroundColor: tx.status === 'success' ? Colors.accentGreen : Colors.accentAmber }]} />
                    <Text style={list.txStatusText}>{tx.status}</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={13} color={Colors.textMuted} style={{ marginLeft: 2 }} />
              </TouchableOpacity>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

const list = StyleSheet.create({
  section: { fontSize: 10, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 8, marginLeft: 2 },
  subSection: { fontSize: 10, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 12, marginBottom: 6, marginLeft: 2 },

  // New Chat Btn
  newChatBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: Colors.primarySurface, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.primaryMuted,
    paddingHorizontal: 14, paddingVertical: 10, marginTop: 4, marginBottom: 8,
  },
  newChatBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primary },

  // Empty wrap
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, marginTop: 4 },
  emptySub: { fontSize: 12, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 16, lineHeight: 18 },
  loadingText: { fontSize: 12, color: Colors.textMuted, marginTop: 8 },

  // Chat items
  chatItem: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  chatItemActive: { backgroundColor: Colors.primarySurface, marginHorizontal: -16, paddingHorizontal: 16, borderRadius: 14, borderBottomWidth: 0 },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.border, marginTop: 5, flexShrink: 0 },
  activeDotLit: { backgroundColor: Colors.accentGreen },
  chatBody: { flex: 1 },
  chatTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  chatTitle: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary, flex: 1, marginRight: 8 },
  chatTime: { fontSize: 10, color: Colors.textMuted, fontWeight: '500' },
  chatPreview: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17, marginBottom: 7 },
  tagsRow: { flexDirection: 'row', gap: 5 },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tagText: { fontSize: 10, fontWeight: '700' },

  // Tx rows
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  txIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  txInfo: { flex: 1 },
  txName: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  txMeta: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  txRight: { alignItems: 'flex-end', flexShrink: 0 },
  txAmount: { fontSize: 13, fontWeight: '800' },
  txStatus: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  txDot: { width: 5, height: 5, borderRadius: 3 },
  txStatusText: { fontSize: 9, color: Colors.textMuted, fontWeight: '500', textTransform: 'capitalize' },
});

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 999 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },

  panel: {
    position: 'absolute', top: 0, left: 0, bottom: 0, width: SIDEBAR_WIDTH,
    backgroundColor: Colors.bg,
    borderRightWidth: 1, borderRightColor: Colors.border,
    shadowColor: '#000', shadowOffset: { width: 8, height: 0 }, shadowOpacity: 0.12, shadowRadius: 24,
  },

  // User header
  userHeader: {
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
    backgroundColor: Colors.bgSurface,
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  avatar: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: Colors.primary,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '800', color: Colors.accent },
  userMeta: { flex: 1 },
  userName: { fontSize: 15, fontWeight: '800', color: Colors.textPrimary },
  userSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  closeBtn: {
    width: 30, height: 30, borderRadius: 9,
    backgroundColor: Colors.bg, borderWidth: 1, borderColor: Colors.border,
    justifyContent: 'center', alignItems: 'center',
  },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balLabel: { fontSize: 10, color: Colors.textMuted, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 },
  balAmount: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, letterSpacing: -0.5 },
  acctPill: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    paddingHorizontal: 10, paddingVertical: 7, alignItems: 'flex-end',
  },
  acctNum: { fontSize: 11, fontWeight: '700', color: Colors.textPrimary },
  acctBank: { fontSize: 9, color: Colors.textMuted, marginTop: 1 },

  // Tab bar
  tabBar: {
    flexDirection: 'row', margin: 16, marginBottom: 0,
    backgroundColor: Colors.bgSurface, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border, padding: 4, gap: 4,
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 9, borderRadius: 9,
  },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  tabTextActive: { color: Colors.white },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },

  // Footer
  footer: { paddingHorizontal: 16 },
  footerDivider: { height: 1, backgroundColor: Colors.border, marginBottom: 8 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  footerLabel: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
});
