import { CacheRepository } from '@/lib/repositories/cache-repository';
import { DatabaseService } from '@/lib/services/database-service';

const mockDbStore = {
  banks: [] as any[],
  sessions: [] as any[],
  transactions: [] as any[],
  messages: [] as any[],
};

const mockDb = {
  runAsync: jest.fn(async (sql: string, params: any[] = []) => {
    if (sql.includes('DELETE FROM banks')) {
      mockDbStore.banks = [];
    } else if (sql.includes('INSERT OR REPLACE INTO banks')) {
      for (let i = 0; i < params.length; i += 3) {
        mockDbStore.banks.push({
          code: params[i],
          name: params[i + 1],
          slug: params[i + 2],
        });
      }
    } else if (sql.includes('DELETE FROM chat_sessions')) {
      mockDbStore.sessions = mockDbStore.sessions.filter((s) => s.user_id !== params[0]);
    } else if (sql.includes('INSERT OR REPLACE INTO chat_sessions')) {
      mockDbStore.sessions.push({
        id: params[0],
        user_id: params[1],
        title: params[2],
        preview: params[3],
        tags: params[4],
        created_at: params[7],
        updated_at: params[8],
      });
    } else if (sql.includes('DELETE FROM transactions')) {
      mockDbStore.transactions = mockDbStore.transactions.filter((t) => t.user_id !== params[0]);
    } else if (sql.includes('INSERT OR REPLACE INTO transactions')) {
      mockDbStore.transactions.push({
        id: params[0],
        user_id: params[1],
        type: params[2],
        name: params[3],
        bank: params[4],
        account_number: params[5],
        amount: params[6],
        category: params[7],
        category_icon: params[8],
        category_color: params[9],
        date: params[10],
        date_iso: params[11],
        reference: params[12],
        narration: params[13],
        balance_after: params[14],
        status: params[15],
        fee: params[16],
        created_at: params[17],
      });
    } else if (sql.includes('DELETE FROM ai_messages')) {
      mockDbStore.messages = mockDbStore.messages.filter((m) => m.session_id !== params[0]);
    } else if (sql.includes('INSERT OR REPLACE INTO ai_messages')) {
      mockDbStore.messages.push({
        id: params[0],
        user_id: params[1],
        session_id: params[2],
        role: params[3],
        type: params[4],
        content: params[5],
        data: params[6],
        created_at: params[8],
      });
    }
    return { lastInsertRowId: 1, changes: 1 };
  }),
  getAllAsync: jest.fn(async (sql: string, params: any[] = []) => {
    if (sql.includes('FROM banks')) {
      return [...mockDbStore.banks];
    }
    if (sql.includes('FROM chat_sessions')) {
      return mockDbStore.sessions.filter((s) => s.user_id === params[0]);
    }
    if (sql.includes('FROM transactions')) {
      return mockDbStore.transactions.filter((t) => t.user_id === params[0]);
    }
    if (sql.includes('FROM ai_messages')) {
      return mockDbStore.messages.filter((m) => m.session_id === params[0]);
    }
    return [];
  }),
  getFirstAsync: jest.fn(async (sql: string, params: any[] = []) => {
    if (sql.includes('FROM transactions WHERE id = ?')) {
      return mockDbStore.transactions.find((t) => t.id === params[0] && t.user_id === params[1]) || null;
    }
    return null;
  }),
};

jest.mock('@/lib/services/database-service', () => {
  return {
    DatabaseService: {
      getInstance: () => ({
        getDatabase: () => mockDb,
        withTransaction: async (action: (db: any) => Promise<any>) => action(mockDb),
      }),
    },
  };
});

describe('CacheRepository (lib/repositories/cache-repository.ts)', () => {
  let repo: CacheRepository;

  beforeEach(() => {
    mockDbStore.banks = [];
    mockDbStore.sessions = [];
    mockDbStore.transactions = [];
    mockDbStore.messages = [];
    jest.clearAllMocks();
    repo = new CacheRepository();
  });

  describe('Banks Caching', () => {
    it('caches banks in batches and ignores invalid entries', async () => {
      const banks = [
        { code: '044', name: 'Access Bank', slug: 'access-bank' },
        { code: '058', name: 'GTBank', slug: 'gtbank' },
        { code: '', name: 'Invalid Bank' },
      ];

      await repo.cacheBanks(banks);
      const cached = await repo.getCachedBanks();

      expect(cached).toHaveLength(2);
      expect(cached[0]).toEqual({ code: '044', name: 'Access Bank', slug: 'access-bank' });
      expect(cached[1]).toEqual({ code: '058', name: 'GTBank', slug: 'gtbank' });
    });

    it('returns empty array when no banks are cached or on error', async () => {
      mockDb.getAllAsync.mockRejectedValueOnce(new Error('DB Query Error'));
      const cached = await repo.getCachedBanks();
      expect(cached).toEqual([]);
    });
  });

  describe('Chat Sessions Caching', () => {
    it('caches and retrieves chat sessions', async () => {
      const sessions: any[] = [
        {
          id: 'sess-1',
          user_id: 'user-1',
          title: 'Transfer help',
          preview: 'I want to send money',
          tags: ['Transfer'],
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ];

      await repo.cacheChatSessions('user-1', sessions);
      const cached = await repo.getCachedChatSessions('user-1');

      expect(cached).toHaveLength(1);
      expect(cached[0].id).toBe('sess-1');
      expect(cached[0].title).toBe('Transfer help');
    });
  });

  describe('Transactions Caching', () => {
    it('caches and retrieves transactions and single transaction by id', async () => {
      const txs: any[] = [
        {
          id: 'tx-123',
          user_id: 'user-1',
          type: 'debit',
          name: 'John Doe',
          bank: 'GTBank',
          account_number: '0123456789',
          amount: 5000,
          category: 'Transfer',
          date: 'Aug 24, 2026',
          date_iso: '2026-08-24T12:00:00Z',
          reference: 'REF-123',
          narration: 'Lunch payment',
          balance_after: 45000,
          status: 'success',
        },
      ];

      await repo.cacheTransactions('user-1', txs);
      const cachedAll = await repo.getCachedTransactions('user-1');
      expect(cachedAll).toHaveLength(1);

      const singleTx = await repo.getCachedTransactionById('tx-123', 'user-1');
      expect(singleTx).toBeDefined();
      expect(singleTx?.amount).toBe(5000);
      expect(singleTx?.name).toBe('John Doe');
    });
  });

  describe('AI Messages Caching', () => {
    it('caches and retrieves messages for a session', async () => {
      const messages: any[] = [
        {
          id: 'msg-1',
          role: 'user',
          type: 'text',
          content: 'Hello',
          data: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      await repo.cacheMessages('sess-1', 'user-1', messages);
      const cached = await repo.getCachedMessages('sess-1');

      expect(cached).toHaveLength(1);
      expect(cached[0].content).toBe('Hello');
    });
  });

  describe('Clear User Cache', () => {
    it('clears all user tables safely', async () => {
      await repo.clearUserCache('user-1');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        'DELETE FROM chat_sessions WHERE user_id = ?',
        ['user-1']
      );
    });
  });
});
