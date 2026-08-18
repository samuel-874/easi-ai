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
import { useTheme } from '@/lib/theme-context';
import { useAuth } from '@/lib/auth-context';
import { useProductTour } from '@/lib/product-tour-context';
import { supabase } from '@/lib/supabase';
import { clearBiometricCredentials } from '@/lib/biometrics';
import { CacheRepository } from '@/lib/repositories/cache-repository';
import * as Haptics from 'expo-haptics';

const { width } = Dimensions.get('window');
const SIDEBAR_WIDTH = width * 0.84;

type Tab = 'chat' | 'transactions';

export interface ChatSessionRow {
  id: string;
  user_id?: string;
  title: string;
  preview: string;
  tags: string[];
  is_archived?: boolean;
  deleted_at?: string | null;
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
  const { colors } = useTheme();
  const { openTour } = useProductTour();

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

  const handleSettingsPress = () => {
    onClose();
    setTimeout(() => router.push('/(app)/settings'), 200);
  };

  return (
    <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
      {/* Overlay */}
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} />
      </Animated.View>

      {/* Panel */}
      <Animated.View
        style={[
          styles.panel,
          {
            transform: [{ translateX: slideX }],
            paddingTop: insets.top,
            backgroundColor: colors.bg,
            borderRightColor: colors.border,
          },
        ]}
      >
        {/* User header */}
        <View style={[styles.userHeader, { borderBottomColor: colors.border, backgroundColor: colors.bgSurface }]}>
          <View style={styles.userRow}>
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <Text style={[styles.avatarText, { color: colors.accent }]}>{initials}</Text>
            </View>
            <View style={styles.userMeta}>
              <Text style={[styles.userName, { color: colors.textPrimary }]}>{fullName}</Text>
              <Text style={[styles.userSub, { color: colors.textSecondary }]}>{bankName} · {tier}</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.closeBtn, { backgroundColor: colors.bg, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onClose();
              }}
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.balanceRow}>
            <View>
              <Text style={[styles.balLabel, { color: colors.textMuted }]}>Available balance</Text>
              <Text style={[styles.balAmount, { color: colors.textPrimary }]}>
                ₦{balance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>
            </View>
            <View style={[styles.acctPill, { backgroundColor: colors.bg, borderColor: colors.border }]}>
              <Text style={[styles.acctNum, { color: colors.textPrimary }]}>{accountNumber}</Text>
              <Text style={[styles.acctBank, { color: colors.textMuted }]}>{bankName}</Text>
            </View>
          </View>
        </View>

        {/* Tab switcher */}
        <View style={[styles.tabBar, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
          {(['chat', 'transactions'] as Tab[]).map((tab) => (
            <Pressable
              key={tab}
              style={({ pressed }) => [styles.tab, activeTab === tab && { backgroundColor: colors.primary }, pressed && { opacity: 0.8 }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setActiveTab(tab);
              }}
            >
              <Ionicons
                name={tab === 'chat' ? 'chatbubble-ellipses-outline' : 'receipt-outline'}
                size={14}
                color={activeTab === tab ? colors.white : colors.textSecondary}
              />
              <Text style={[styles.tabText, { color: activeTab === tab ? colors.white : colors.textSecondary }]}>
                {tab === 'chat' ? 'Chat History' : 'Transactions'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Content */}
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {activeTab === 'chat' ? (
            <ChatTab
              userId={user?.id}
              activeSessionId={activeSessionId}
              onSelectSession={(sid) => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onClose();
                onSelectSession?.(sid);
              }}
              onNewChat={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onClose();
                onNewChat?.();
              }}
            />
          ) : (
            <TxTab userId={user?.id} onPress={(txId) => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              goToTx(txId);
            }} />
          )}
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={[styles.footerDivider, { backgroundColor: colors.border }]} />
          {[
            { icon: 'sparkles-outline', label: 'App Feature Tour', danger: false },
            { icon: 'settings-outline', label: 'Settings', danger: false },
            { icon: 'help-circle-outline', label: 'Help & Support', danger: false },
            { icon: 'log-out-outline', label: 'Sign Out', danger: true },
          ].map((item) => (
            <Pressable
              key={item.label}
              style={({ pressed }) => [styles.footerItem, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (item.label === 'Sign Out') {
                  handleSignOut();
                } else if (item.label === 'Settings') {
                  handleSettingsPress();
                } else if (item.label === 'App Feature Tour') {
                  onClose();
                  setTimeout(() => openTour(0), 260);
                }
              }}
            >
              <Ionicons name={item.icon as any} size={18} color={item.danger ? colors.accentRed : colors.textSecondary} />
              <Text style={[styles.footerLabel, { color: item.danger ? colors.accentRed : colors.textSecondary }]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// CHAT HISTORY TAB (WITH LOCAL SQLITE CACHING)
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
  const { colors } = useTheme();
  const [sessions, setSessions] = useState<ChatSessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = useCallback(async () => {
    if (!userId) return;

    const cacheRepo = new CacheRepository();

    // 1. Read cached data first
    const cached = await cacheRepo.getCachedChatSessions(userId);
    if (cached.length > 0) {
      setSessions(cached);
      setLoading(false);
    }

    // 2. Fetch fresh data from API
    try {
      const { data, error } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });

      if (!error && data) {
        const fetchedSessions = data as ChatSessionRow[];
        setSessions(fetchedSessions);
        // 3. Update SQLite cache
        await cacheRepo.cacheChatSessions(userId, fetchedSessions);
      }
    } catch (err) {
      console.log('[EXPO LOG][SIDEBAR] Error fetching fresh chat sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const tagColors: Record<string, string> = {
    Active: colors.accentGreen,
    Transfer: colors.primary,
    Insight: colors.accentAmber,
    Credit: colors.accentGreen,
    Bills: '#A855F7',
    Snap: '#06B6D4',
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
      <TouchableOpacity
        style={[
          list.newChatBtn,
          { backgroundColor: colors.primarySurface, borderColor: colors.primaryMuted },
        ]}
        onPress={onNewChat}
        activeOpacity={0.8}
      >
        <Ionicons name="add-circle" size={20} color={colors.primary} />
        <Text style={[list.newChatBtnText, { color: colors.primary }]}>New Conversation</Text>
      </TouchableOpacity>

      <Text style={[list.section, { color: colors.textMuted }]}>Recent Conversations</Text>

      {loading && sessions.length === 0 ? (
        <View style={list.emptyWrap}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[list.loadingText, { color: colors.textMuted }]}>Loading conversations...</Text>
        </View>
      ) : sessions.length === 0 ? (
        <View style={list.emptyWrap}>
          <Ionicons name="chatbubbles-outline" size={32} color={colors.textMuted} />
          <Text style={[list.emptyTitle, { color: colors.textPrimary }]}>No conversations yet</Text>
          <Text style={[list.emptySub, { color: colors.textSecondary }]}>Start a new chat to ask Easi anything about your finances.</Text>
        </View>
      ) : (
        sessions.map((s) => {
          const isActive = s.id === activeSessionId;
          const tags = s.tags && s.tags.length > 0 ? s.tags : ['Active'];
          return (
            <TouchableOpacity
              key={s.id}
              style={[
                list.chatItem,
                { borderBottomColor: colors.border },
                isActive && { backgroundColor: colors.primarySurface, borderBottomWidth: 0 },
              ]}
              onPress={() => onSelectSession(s.id)}
              activeOpacity={0.75}
            >
              <View style={[list.activeDot, { backgroundColor: colors.border }, isActive && { backgroundColor: colors.accentGreen }]} />
              <View style={list.chatBody}>
                <View style={list.chatTopRow}>
                  <Text style={[list.chatTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {s.title}
                  </Text>
                  <Text style={[list.chatTime, { color: colors.textMuted }]}>{formatTime(s.updated_at)}</Text>
                </View>
                <Text style={[list.chatPreview, { color: colors.textSecondary }]} numberOfLines={2}>
                  {s.preview || 'No messages yet'}
                </Text>
                <View style={list.tagsRow}>
                  {tags.map((tag) => (
                    <View key={tag} style={[list.tag, { backgroundColor: (tagColors[tag] || colors.primary) + '18' }]}>
                      <Text style={[list.tagText, { color: tagColors[tag] || colors.primary }]}>{tag}</Text>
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
// TRANSACTIONS TAB (WITH LOCAL SQLITE CACHING)
// ──────────────────────────────────────────────────────────────────────────────
function TxTab({
  userId,
  onPress,
}: {
  userId?: string;
  onPress: (txId: string) => void;
}) {
  const { colors } = useTheme();
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTransactions = useCallback(async () => {
    if (!userId) return;

    const cacheRepo = new CacheRepository();

    // 1. Read cached data first
    const cached = await cacheRepo.getCachedTransactions(userId);
    if (cached.length > 0) {
      setTransactions(cached);
      setLoading(false);
    }

    // 2. Fetch fresh data from API
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .order('date_iso', { ascending: false });

      if (!error && data) {
        const fetchedTx = data as TransactionRow[];
        setTransactions(fetchedTx);
        // 3. Update SQLite cache
        await cacheRepo.cacheTransactions(userId, fetchedTx);
      }
    } catch (err) {
      console.log('[EXPO LOG][SIDEBAR] Error fetching fresh transactions:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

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
      <Text style={[list.section, { color: colors.textMuted }]}>Recent Transactions</Text>

      {loading && transactions.length === 0 ? (
        <View style={list.emptyWrap}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[list.loadingText, { color: colors.textMuted }]}>Loading transactions...</Text>
        </View>
      ) : transactions.length === 0 ? (
        <View style={list.emptyWrap}>
          <Ionicons name="receipt-outline" size={32} color={colors.textMuted} />
          <Text style={[list.emptyTitle, { color: colors.textPrimary }]}>No transactions yet</Text>
          <Text style={[list.emptySub, { color: colors.textSecondary }]}>Your deposits and transfers will appear here automatically.</Text>
        </View>
      ) : (
        grouped.map(([label, items]) => (
          <View key={label}>
            <Text style={[list.subSection, { color: colors.textMuted }]}>{label}</Text>
            {items.map((tx) => (
              <TouchableOpacity
                key={tx.id}
                style={[list.txRow, { borderBottomColor: colors.border }]}
                onPress={() => onPress(tx.id)}
                activeOpacity={0.75}
              >
                <View style={[list.txIcon, { backgroundColor: (tx.category_color || colors.primary) + '18' }]}>
                  <Ionicons name={(tx.category_icon as any) || 'swap-horizontal'} size={17} color={tx.category_color || colors.primary} />
                </View>
                <View style={list.txInfo}>
                  <Text style={[list.txName, { color: colors.textPrimary }]} numberOfLines={1}>{tx.name}</Text>
                  <Text style={[list.txMeta, { color: colors.textMuted }]}>{tx.category} · {tx.date ? tx.date.split(',')[0] : 'Transfer'}</Text>
                </View>
                <View style={list.txRight}>
                  <Text style={[list.txAmount, { color: tx.type === 'credit' ? colors.accentGreen : colors.textPrimary }]}>
                    {tx.type === 'credit' ? '+' : '−'}₦{tx.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </Text>
                  <View style={list.txStatus}>
                    <View style={[list.txDot, { backgroundColor: tx.status === 'success' ? colors.accentGreen : colors.accentAmber }]} />
                    <Text style={[list.txStatusText, { color: colors.textMuted }]}>{tx.status}</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={13} color={colors.textMuted} style={{ marginLeft: 2 }} />
              </TouchableOpacity>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

const list = StyleSheet.create({
  section: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 8, marginLeft: 2 },
  subSection: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 12, marginBottom: 6, marginLeft: 2 },

  // New Chat Btn
  newChatBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, borderWidth: 1,
    paddingHorizontal: 14, paddingVertical: 10, marginTop: 4, marginBottom: 8,
  },
  newChatBtnText: { fontSize: 13, fontWeight: '700' },

  // Empty wrap
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  emptySub: { fontSize: 12, textAlign: 'center', paddingHorizontal: 16, lineHeight: 18 },
  loadingText: { fontSize: 12, marginTop: 8 },

  // Chat items
  chatItem: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, gap: 10, borderBottomWidth: 1 },
  activeDot: { width: 7, height: 7, borderRadius: 4, marginTop: 5, flexShrink: 0 },
  chatBody: { flex: 1 },
  chatTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  chatTitle: { fontSize: 13, fontWeight: '700', flex: 1, marginRight: 8 },
  chatTime: { fontSize: 10, fontWeight: '500' },
  chatPreview: { fontSize: 12, lineHeight: 17, marginBottom: 7 },
  tagsRow: { flexDirection: 'row', gap: 5 },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tagText: { fontSize: 10, fontWeight: '700' },

  // Tx rows
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 10, borderBottomWidth: 1 },
  txIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  txInfo: { flex: 1 },
  txName: { fontSize: 13, fontWeight: '700' },
  txMeta: { fontSize: 11, marginTop: 2 },
  txRight: { alignItems: 'flex-end', flexShrink: 0 },
  txAmount: { fontSize: 13, fontWeight: '800' },
  txStatus: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  txDot: { width: 5, height: 5, borderRadius: 3 },
  txStatusText: { fontSize: 9, fontWeight: '500', textTransform: 'capitalize' },
});

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 999 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },

  panel: {
    position: 'absolute', top: 0, left: 0, bottom: 0, width: SIDEBAR_WIDTH,
    borderRightWidth: 1,
    shadowColor: '#000', shadowOffset: { width: 8, height: 0 }, shadowOpacity: 0.12, shadowRadius: 24,
  },

  // User header
  userHeader: {
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16,
    borderBottomWidth: 1,
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  avatar: {
    width: 44, height: 44, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '800' },
  userMeta: { flex: 1 },
  userName: { fontSize: 15, fontWeight: '800' },
  userSub: { fontSize: 12, marginTop: 2 },
  closeBtn: {
    width: 30, height: 30, borderRadius: 9,
    borderWidth: 1, justifyContent: 'center', alignItems: 'center',
  },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balLabel: { fontSize: 10, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 },
  balAmount: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  acctPill: {
    borderRadius: 10, borderWidth: 1,
    paddingHorizontal: 10, paddingVertical: 7, alignItems: 'flex-end',
  },
  acctNum: { fontSize: 11, fontWeight: '700' },
  acctBank: { fontSize: 9, marginTop: 1 },

  // Tab bar
  tabBar: {
    flexDirection: 'row', margin: 16, marginBottom: 0,
    borderRadius: 12, borderWidth: 1, padding: 4, gap: 4,
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 9, borderRadius: 9,
  },
  tabText: { fontSize: 12, fontWeight: '700' },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },

  // Footer
  footer: { paddingHorizontal: 16 },
  footerDivider: { height: 1, marginBottom: 8 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  footerLabel: { fontSize: 14, fontWeight: '600' },
});
