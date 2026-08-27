import { DatabaseService } from '../services/database-service';
import { ChatSessionRow, TransactionRow } from '@/components/sidebar';

export interface CachedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  type: string;
  content: string;
  data: any | null;
  created_at: string;
}

export class CacheRepository {
  private dbService = DatabaseService.getInstance();

  // ─── CHAT SESSIONS ────────────────────────────────────────────────────────
  public async cacheChatSessions(userId: string, sessions: ChatSessionRow[]): Promise<void> {
    try {
      await this.dbService.withTransaction(async (db) => {
        await db.runAsync('DELETE FROM chat_sessions WHERE user_id = ?', [userId]);
        for (const s of sessions) {
          await db.runAsync(
            `INSERT OR REPLACE INTO chat_sessions
             (id, user_id, title, preview, tags, is_archived, deleted_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              s.id,
              userId,
              s.title,
              s.preview || '',
              JSON.stringify(s.tags || []),
              0,
              null,
              s.created_at,
              s.updated_at,
            ]
          );
        }
      });
      console.log(`[EXPO LOG][CACHE_REPO] Cached ${sessions.length} chat sessions for user:`, userId);
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error caching chat sessions:', e);
    }
  }

  public async getCachedChatSessions(userId: string): Promise<ChatSessionRow[]> {
    try {
      const db = this.dbService.getDatabase();
      const rows = await db.getAllAsync<any>(
        'SELECT * FROM chat_sessions WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
        [userId]
      );
      return rows.map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        title: r.title,
        preview: r.preview,
        tags: r.tags ? JSON.parse(r.tags) : ['Active'],
        created_at: r.created_at,
        updated_at: r.updated_at,
      }));
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error getting cached chat sessions:', e);
      return [];
    }
  }

  // ─── TRANSACTIONS ─────────────────────────────────────────────────────────
  public async cacheTransactions(userId: string, transactions: TransactionRow[]): Promise<void> {
    try {
      await this.dbService.withTransaction(async (db) => {
        await db.runAsync('DELETE FROM transactions WHERE user_id = ?', [userId]);
        for (const tx of transactions) {
          await db.runAsync(
            `INSERT OR REPLACE INTO transactions
             (id, user_id, type, name, bank, account_number, amount, category, category_icon, category_color, date, date_iso, reference, narration, balance_after, status, fee, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              tx.id,
              userId,
              tx.type,
              tx.name,
              tx.bank || '',
              tx.account_number || '',
              tx.amount,
              tx.category || 'Transfer',
              tx.category_icon || 'arrow-up-circle',
              tx.category_color || '#6C63FF',
              tx.date,
              tx.date_iso,
              tx.reference || '',
              tx.narration || '',
              tx.balance_after || 0,
              tx.status || 'success',
              tx.fee || null,
              tx.created_at || tx.date_iso,
            ]
          );
        }
      });
      console.log(`[EXPO LOG][CACHE_REPO] Cached ${transactions.length} transactions for user:`, userId);
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error caching transactions:', e);
    }
  }

  public async getCachedTransactions(userId: string): Promise<TransactionRow[]> {
    try {
      const db = this.dbService.getDatabase();
      const rows = await db.getAllAsync<any>(
        'SELECT * FROM transactions WHERE user_id = ? ORDER BY date_iso DESC',
        [userId]
      );
      return rows.map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        type: r.type,
        name: r.name,
        bank: r.bank,
        account_number: r.account_number,
        amount: r.amount,
        category: r.category,
        category_icon: r.category_icon,
        category_color: r.category_color,
        date: r.date,
        date_iso: r.date_iso,
        reference: r.reference,
        narration: r.narration,
        balance_after: r.balance_after,
        status: r.status,
        fee: r.fee,
        created_at: r.created_at,
      }));
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error getting cached transactions:', e);
      return [];
    }
  }

  public async getCachedTransactionById(id: string, userId: string): Promise<TransactionRow | null> {
    try {
      const db = this.dbService.getDatabase();
      const r = await db.getFirstAsync<any>(
        'SELECT * FROM transactions WHERE id = ? AND user_id = ?',
        [id, userId]
      );
      if (!r) return null;
      return {
        id: r.id,
        user_id: r.user_id,
        type: r.type,
        name: r.name,
        bank: r.bank,
        account_number: r.account_number,
        amount: r.amount,
        category: r.category,
        category_icon: r.category_icon,
        category_color: r.category_color,
        date: r.date,
        date_iso: r.date_iso,
        reference: r.reference,
        narration: r.narration,
        balance_after: r.balance_after,
        status: r.status,
        fee: r.fee,
        created_at: r.created_at,
      };
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error getting cached transaction by id:', e);
      return null;
    }
  }

  // ─── AI MESSAGES ──────────────────────────────────────────────────────────
  public async cacheMessages(sessionId: string, userId: string, messages: CachedChatMessage[]): Promise<void> {
    try {
      await this.dbService.withTransaction(async (db) => {
        await db.runAsync('DELETE FROM ai_messages WHERE session_id = ?', [sessionId]);
        for (const m of messages) {
          await db.runAsync(
            `INSERT OR REPLACE INTO ai_messages
             (id, user_id, session_id, role, type, content, data, deleted_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              m.id,
              userId,
              sessionId,
              m.role,
              m.type || 'text',
              m.content,
              m.data ? JSON.stringify(m.data) : null,
              null,
              m.created_at,
            ]
          );
        }
      });
      console.log(`[EXPO LOG][CACHE_REPO] Cached ${messages.length} messages for session:`, sessionId);
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error caching messages:', e);
    }
  }

  public async getCachedMessages(sessionId: string): Promise<CachedChatMessage[]> {
    try {
      const db = this.dbService.getDatabase();
      const rows = await db.getAllAsync<any>(
        'SELECT * FROM ai_messages WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
        [sessionId]
      );
      return rows.map((r: any) => ({
        id: r.id,
        role: r.role,
        type: r.type,
        content: r.content,
        data: r.data ? JSON.parse(r.data) : null,
        created_at: r.created_at,
      }));
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error getting cached messages:', e);
      return [];
    }
  }

  // ─── BANKS ────────────────────────────────────────────────────────────────
  public async cacheBanks(banks: Array<{ name: string; code: string; slug?: string }>): Promise<void> {
    try {
      const validBanks = banks.filter((b) => b && b.code && b.name);
      if (validBanks.length === 0) return;

      await this.dbService.withTransaction(async (db) => {
        await db.runAsync('DELETE FROM banks');
        const CHUNK_SIZE = 50;
        for (let i = 0; i < validBanks.length; i += CHUNK_SIZE) {
          const chunk = validBanks.slice(i, i + CHUNK_SIZE);
          const placeholders = chunk.map(() => '(?, ?, ?)').join(', ');
          const values: any[] = [];
          for (const b of chunk) {
            values.push(b.code, b.name, b.slug || '');
          }
          await db.runAsync(
            `INSERT OR REPLACE INTO banks (code, name, slug) VALUES ${placeholders}`,
            values
          );
        }
      });
      console.log(`[EXPO LOG][CACHE_REPO] Cached ${validBanks.length} banks into SQLite`);
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error caching banks:', e);
    }
  }

  public async getCachedBanks(): Promise<Array<{ name: string; code: string; slug?: string }>> {
    try {
      const db = this.dbService.getDatabase();
      const rows = await db.getAllAsync<any>('SELECT code, name, slug FROM banks ORDER BY name ASC');
      return rows.map((r: any) => ({
        code: r.code,
        name: r.name,
        slug: r.slug || undefined,
      }));
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error getting cached banks:', e);
      return [];
    }
  }

  public async clearUserCache(userId: string): Promise<void> {
    try {
      await this.dbService.withTransaction(async (db) => {
        await db.runAsync('DELETE FROM chat_sessions WHERE user_id = ?', [userId]);
        await db.runAsync('DELETE FROM transactions WHERE user_id = ?', [userId]);
        await db.runAsync('DELETE FROM ai_messages WHERE user_id = ?', [userId]);
      });
      console.log('[EXPO LOG][CACHE_REPO] Cleared local cache for user:', userId);
    } catch (e) {
      console.error('[EXPO LOG][CACHE_REPO] Error clearing user cache:', e);
    }
  }
}

