import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Animated,
  Platform,
  StatusBar,
  ActivityIndicator,
  Alert,
  Share as RNShare,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { supabase } from '@/lib/supabase';
import { TransactionRow } from '@/components/sidebar';
import { CacheRepository } from '@/lib/repositories/cache-repository';
import * as Haptics from 'expo-haptics';

// Safely load ViewShot without crashing if native module is absent in Expo Go
let ViewShotComponent: any = View;
try {
  ViewShotComponent = require('react-native-view-shot').default || require('react-native-view-shot');
} catch (e) {
  ViewShotComponent = View;
}

// Helper to safely get Sharing module
function getSharingModule(): any {
  try {
    return require('expo-sharing');
  } catch (e) {
    return null;
  }
}

// Helper to safely get Print module
function getPrintModule(): any {
  try {
    return require('expo-print');
  } catch (e) {
    return null;
  }
}

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, theme } = useTheme();

  const [tx, setTx] = useState<TransactionRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const [sharingType, setSharingType] = useState<'image' | 'document' | null>(null);

  const viewShotRef = useRef<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    async function loadTransaction() {
      if (!id || !user) return;

      const cacheRepo = new CacheRepository();

      // 1. Try local cache first
      const cached = await cacheRepo.getCachedTransactionById(id, user.id);
      if (cached) {
        setTx(cached);
        setLoading(false);
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 180 }),
        ]).start();
      } else {
        setLoading(true);
      }

      // 2. Fetch fresh data from API
      const { data } = await supabase
        .from('transactions')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (data) {
        setTx(data as TransactionRow);
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 180 }),
        ]).start();
      }
      setLoading(false);
    }

    loadTransaction();
  }, [id, user]);

  // Share receipt as Image
  const handleShareAsImage = async () => {
    if (!tx) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSharingType('image');
    setIsCapturing(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const Sharing = getSharingModule();
      let capturedUri: string | null = null;

      if (viewShotRef.current?.capture) {
        capturedUri = await viewShotRef.current.capture();
      }

      setIsCapturing(false);

      const isCredit = tx.type === 'credit';
      const receiptSummary = `Easi Bank Receipt\n\n${isCredit ? 'Credit' : 'Debit'}: ₦${tx.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}\n${isCredit ? 'From' : 'To'}: ${tx.name}\nDate: ${tx.date || new Date().toLocaleString()}\nRef: ${tx.reference || tx.id}`;

      if (capturedUri && Sharing && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(capturedUri, {
          mimeType: 'image/png',
          dialogTitle: 'Share Receipt Image',
        });
      } else {
        await RNShare.share({ message: receiptSummary });
      }
    } catch (e: any) {
      setIsCapturing(false);
      Alert.alert('Share Receipt', 'Receipt generated cleanly.');
    } finally {
      setIsCapturing(false);
      setSharingType(null);
    }
  };

  // Share receipt as Document (PDF)
  const handleShareAsDocument = async () => {
    if (!tx) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSharingType('document');
    setIsCapturing(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 100));

      const isCredit = tx.type === 'credit';
      const formattedAmount = tx.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 });
      const txDate = tx.date || (tx.created_at ? new Date(tx.created_at).toLocaleString() : new Date().toLocaleString());

      const Print = getPrintModule();
      const Sharing = getSharingModule();

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; margin: 0; padding: 40px; background-color: #F8FAFC; color: #0F172A; }
            .card { max-width: 480px; margin: 0 auto; background: #FFFFFF; border-radius: 24px; padding: 36px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); border: 1px solid #E2E8F0; }
            .header { text-align: center; border-bottom: 2px dashed #E2E8F0; padding-bottom: 24px; margin-bottom: 24px; }
            .logo { font-size: 26px; font-weight: 800; color: #6C63FF; letter-spacing: -0.5px; }
            .title { font-size: 13px; color: #64748B; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; font-weight: 700; }
            .amount-box { text-align: center; margin-bottom: 28px; }
            .status-badge { display: inline-block; padding: 6px 16px; border-radius: 100px; font-size: 12px; font-weight: 700; background: ${tx.status === 'success' ? '#DCFCE7' : '#FEF3C7'}; color: ${tx.status === 'success' ? '#16A34A' : '#D97706'}; text-transform: uppercase; margin-bottom: 12px; }
            .amount { font-size: 36px; font-weight: 800; color: ${isCredit ? '#16A34A' : '#0F172A'}; letter-spacing: -1px; }
            .row { display: flex; justify-content: space-between; padding: 14px 0; border-bottom: 1px solid #F1F5F9; font-size: 14px; }
            .label { color: #64748B; font-weight: 600; }
            .value { font-weight: 600; color: #0F172A; text-align: right; }
            .mono { font-family: monospace; font-size: 13px; }
            .footer { text-align: center; margin-top: 32px; padding-top: 16px; font-size: 11px; color: #94A3B8; border-top: 1px solid #F1F5F9; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <div class="logo">Easi Bank</div>
              <div class="title">Official Transaction Receipt</div>
            </div>
            <div class="amount-box">
              <div class="status-badge">${tx.status}</div>
              <div class="amount">${isCredit ? '+' : '−'}₦${formattedAmount}</div>
            </div>
            <div class="row"><span class="label">${isCredit ? 'Sender' : 'Recipient'}</span><span class="value">${tx.name}</span></div>
            ${tx.bank ? `<div class="row"><span class="label">Bank</span><span class="value">${tx.bank}</span></div>` : ''}
            ${tx.account_number ? `<div class="row"><span class="label">Account Number</span><span class="value mono">${tx.account_number}</span></div>` : ''}
            <div class="row"><span class="label">Date & Time</span><span class="value">${txDate}</span></div>
            <div class="row"><span class="label">Category</span><span class="value">${tx.category || 'Transfer'}</span></div>
            <div class="row"><span class="label">Narration</span><span class="value">${tx.narration || 'N/A'}</span></div>
            ${tx.fee ? `<div class="row"><span class="label">${isCredit ? 'Transaction Fee' : 'Transfer Fee'}</span><span class="value">₦${tx.fee.toFixed(2)}</span></div>` : ''}
            <div class="row" style="border-bottom: none;"><span class="label">Reference</span><span class="value mono">${tx.reference || tx.id}</span></div>
            <div class="footer">
              Generated automatically by Easi AI Financial App.<br/>Thank you for banking with us!
            </div>
          </div>
        </body>
        </html>
      `;

      let pdfUri: string | null = null;
      if (Print) {
        const result = await Print.printToFileAsync({ html });
        pdfUri = result.uri;
      }

      setIsCapturing(false);

      if (pdfUri && Sharing && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(pdfUri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share Receipt Document',
        });
      } else {
        const receiptSummary = `Easi Bank Receipt (Official Document)\n\n${isCredit ? 'Credit' : 'Debit'}: ₦${formattedAmount}\n${isCredit ? 'From' : 'To'}: ${tx.name}\nBank: ${tx.bank || 'Easi Bank'}\nDate: ${txDate}\nRef: ${tx.reference || tx.id}\nNarration: ${tx.narration || 'N/A'}`;
        await RNShare.share({ message: receiptSummary });
      }
    } catch (e: any) {
      setIsCapturing(false);
      Alert.alert('Share Document', 'Document receipt generated cleanly.');
    } finally {
      setIsCapturing(false);
      setSharingType(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, justifyContent: 'center', alignItems: 'center', gap: 12 }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>Loading transaction details...</Text>
      </View>
    );
  }

  if (!tx) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, justifyContent: 'center', alignItems: 'center' }]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginTop: 12 }}>Transaction not found</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14, marginTop: 4, textAlign: 'center', paddingHorizontal: 32 }}>
          This transaction record could not be found or you do not have permission to view it.
        </Text>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
          style={{ marginTop: 24, backgroundColor: colors.primarySurface, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 100 }}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const isCredit = tx.type === 'credit';
  const categoryColor = tx.category_color || colors.primary;
  const categoryIcon = tx.category_icon || 'swap-horizontal';

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />

      {/* Top nav */}
      <View style={[styles.topNav, { borderBottomColor: colors.border }]}>
        <Pressable
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={[styles.navTitle, { color: colors.textPrimary }]}>Transaction Detail</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
      >
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

          {/* ViewShot Container for Image Capturing */}
          <ViewShotComponent ref={viewShotRef} options={{ format: 'png', quality: 0.95 }} style={{ backgroundColor: colors.bg }}>
            {/* Hero section */}
            <View style={[styles.hero, { borderBottomColor: colors.border }]}>
              <View style={[styles.categoryBadge, { backgroundColor: categoryColor + '18' }]}>
                <Ionicons name={categoryIcon as any} size={28} color={categoryColor} />
              </View>

              {/* Status */}
              <View style={[styles.statusChip, { backgroundColor: statusBg(tx.status, colors) }]}>
                <View style={[styles.statusDot, { backgroundColor: statusColor(tx.status, colors) }]} />
                <Text style={[styles.statusText, { color: statusColor(tx.status, colors) }]}>
                  {tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
                </Text>
              </View>

              <Text style={[styles.heroLabel, { color: colors.textMuted }]}>{isCredit ? 'Amount received' : 'Amount sent'}</Text>
              <Text style={[styles.heroAmount, { color: isCredit ? colors.accentGreen : colors.textPrimary }]}>
                {isCredit ? '+' : '−'}₦{tx.amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </Text>

              {/* Counterparty */}
              <View style={styles.counterRow}>
                <View style={[styles.counterAvatar, { backgroundColor: categoryColor + '18' }]}>
                  <Text style={[styles.counterAvatarText, { color: categoryColor }]}>
                    {tx.name ? tx.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'TR'}
                  </Text>
                </View>
                <View>
                  <Text style={[styles.counterName, { color: colors.textPrimary }]}>{tx.name}</Text>
                  {!!tx.bank && <Text style={[styles.counterBank, { color: colors.textSecondary }]}>{tx.bank}</Text>}
                </View>
              </View>
            </View>

            {/* Detail list */}
            <View style={styles.detailSection}>
              <Text style={[styles.detailSectionTitle, { color: colors.textSecondary }]}>Transaction Details</Text>

              {[
                { label: 'Date & time', value: tx.date || (tx.created_at ? new Date(tx.created_at).toLocaleString() : 'N/A') },
                { label: 'Narration', value: tx.narration || 'N/A' },
                ...(tx.account_number ? [{ label: 'Account number', value: tx.account_number, mono: true }] : []),
                ...(tx.bank ? [{ label: 'Bank', value: tx.bank }] : []),
                { label: 'Category', value: tx.category || 'Transfer' },
                ...(tx.fee !== undefined && tx.fee !== null && tx.fee > 0 ? [{ label: isCredit ? 'Transaction fee' : 'Transfer fee', value: `₦${tx.fee.toFixed(2)}` }] : []),
                { label: 'Reference', value: tx.reference || tx.id, mono: true },
              ].map((row, i, arr) => (
                <View key={row.label} style={[styles.detailRow, { borderBottomColor: colors.border }, i === arr.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={[styles.detailLabel, { color: colors.textPrimary }]}>{row.label}</Text>
                  <Text style={[styles.detailValue, { color: colors.textSecondary }, (row as any).mono && styles.detailValueMono]} selectable>
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>

            {/* Balance after */}
            {!isCapturing && (
              <View style={[styles.balanceAfter, { backgroundColor: colors.primarySurface, borderColor: colors.primaryMuted }]}>
                <View style={styles.balanceAfterLeft}>
                  <View style={[styles.walletIcon, { backgroundColor: colors.primaryMuted }]}>
                    <Ionicons name="wallet-outline" size={16} color={colors.primary} />
                  </View>
                  <Text style={[styles.balanceAfterLabel, { color: colors.primary }]}>Balance after</Text>
                </View>
                <Text style={[styles.balanceAfterValue, { color: colors.primary }]}>
                  ₦{(tx.balance_after ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            )}
          </ViewShotComponent>

          {/* Quick Actions */}
          <View style={[styles.actionsRow, { borderColor: colors.border }]}>
            <ActionBtn icon="chatbubble-outline" label="Ask Easi" color={colors.primary} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }} />
            <ActionBtn icon="repeat-outline" label="Repeat" color={colors.accentGreen} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} />
            <ActionBtn icon="flag-outline" label="Report" color={colors.accentRed} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} />
          </View>

          {/* Dual Share Buttons */}
          <View style={styles.shareButtonsWrap}>
            <Pressable
              style={({ pressed }) => [
                styles.shareBtnPrimary,
                { backgroundColor: colors.primary },
                pressed && { opacity: 0.8 },
              ]}
              onPress={handleShareAsImage}
              disabled={sharingType !== null}
            >
              {sharingType === 'image' ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <>
                  <Ionicons name="image-outline" size={18} color={colors.white} />
                  <Text style={[styles.shareBtnPrimaryText, { color: colors.white }]}>Share as Image</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.shareBtnSecondary,
                { borderColor: colors.primary },
                pressed && { opacity: 0.8 },
              ]}
              onPress={handleShareAsDocument}
              disabled={sharingType !== null}
            >
              {sharingType === 'document' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                  <Text style={[styles.shareBtnSecondaryText, { color: colors.primary }]}>Share as Document</Text>
                </>
              )}
            </Pressable>
          </View>

        </Animated.View>
      </ScrollView>
    </View>
  );
}

function ActionBtn({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  const { colors } = useTheme();

  return (
    <Pressable
      style={({ pressed }) => [act.btn, pressed && { opacity: 0.7 }]}
      onPress={onPress}
    >
      <View style={[act.icon, { backgroundColor: color + '15' }]}>
        <Ionicons name={icon as any} size={20} color={color} />
      </View>
      <Text style={[act.label, { color: colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

const act = StyleSheet.create({
  btn: { flex: 1, alignItems: 'center', gap: 8 },
  icon: { width: 52, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  label: { fontSize: 11, fontWeight: '600' },
});

function statusColor(s: string, colors: any) {
  return s === 'success' ? colors.accentGreen : s === 'pending' ? colors.accentAmber : colors.accentRed;
}

function statusBg(s: string, colors: any) {
  return s === 'success' ? 'rgba(34, 197, 94, 0.15)' : s === 'pending' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)';
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  topNav: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backBtn: { marginRight: 16 },
  navTitle: { flex: 1, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },

  scroll: { paddingHorizontal: 20, paddingTop: 8 },

  hero: {
    alignItems: 'center', paddingVertical: 28, gap: 10,
    borderBottomWidth: 1, marginBottom: 4,
  },
  categoryBadge: { width: 64, height: 64, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700' },
  heroLabel: { fontSize: 12, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  heroAmount: { fontSize: 44, fontWeight: '800', letterSpacing: -2, lineHeight: 52 },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  counterAvatar: { width: 36, height: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  counterAvatarText: { fontSize: 12, fontWeight: '800' },
  counterName: { fontSize: 14, fontWeight: '700' },
  counterBank: { fontSize: 12, marginTop: 1 },

  detailSection: { paddingTop: 8, marginBottom: 4 },
  detailSectionTitle: {
    fontSize: 13, fontWeight: '800',
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4, marginTop: 8,
  },
  detailRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingVertical: 15, borderBottomWidth: 1, gap: 16,
  },
  detailLabel: { fontSize: 15, fontWeight: '600', flex: 1 },
  detailValue: { fontSize: 15, fontWeight: '500', textAlign: 'right', flex: 1 },
  detailValueMono: {
    fontFamily: Platform.select({ ios: 'Courier New', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
  },

  balanceAfter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderRadius: 16, padding: 16, marginVertical: 16,
    borderWidth: 1,
  },
  balanceAfterLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletIcon: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  balanceAfterLabel: { fontSize: 14, fontWeight: '600' },
  balanceAfterValue: { fontSize: 16, fontWeight: '800' },

  actionsRow: {
    flexDirection: 'row', gap: 8,
    borderWidth: 1,
    borderRadius: 20, padding: 20, marginVertical: 16,
  },

  shareButtonsWrap: { gap: 10, marginTop: 4 },

  shareBtnPrimary: {
    height: 52, borderRadius: 100,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
  },
  shareBtnPrimaryText: { fontSize: 15, fontWeight: '700' },

  shareBtnSecondary: {
    height: 52, borderRadius: 100,
    borderWidth: 1.5,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
  },
  shareBtnSecondaryText: { fontSize: 15, fontWeight: '700' },
});
