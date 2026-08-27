import { DatabaseService } from '@/lib/services/database-service';
import * as SQLite from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const mockDb = {
    getFirstAsync: jest.fn(async () => ({ user_version: 0 })),
    getAllAsync: jest.fn(async () => []),
    runAsync: jest.fn(async () => ({ lastInsertRowId: 1, changes: 1 })),
    execAsync: jest.fn(async () => {}),
    withTransactionAsync: jest.fn(async (callback: () => Promise<void>) => {
      await callback();
    }),
  };

  return {
    openDatabaseSync: jest.fn(() => mockDb),
    openDatabaseAsync: jest.fn(async () => mockDb),
  };
});

describe('DatabaseService (lib/services/database-service.ts)', () => {
  let dbService: DatabaseService;

  beforeEach(() => {
    jest.clearAllMocks();
    dbService = DatabaseService.getInstance();
  });

  it('returns singleton instance', () => {
    const inst1 = DatabaseService.getInstance();
    const inst2 = DatabaseService.getInstance();
    expect(inst1).toBe(inst2);
  });

  it('initializes database and executes migrations if user_version < 3', async () => {
    const db = await dbService.initialize();
    expect(db).toBeDefined();
    expect(SQLite.openDatabaseSync).toHaveBeenCalledWith('easi_app.db');
  });

  it('serializes concurrent transactions with withTransaction', async () => {
    const executionOrder: number[] = [];

    const p1 = dbService.withTransaction(async () => {
      await new Promise((r) => setTimeout(r, 20));
      executionOrder.push(1);
      return 'one';
    });

    const p2 = dbService.withTransaction(async () => {
      executionOrder.push(2);
      return 'two';
    });

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1).toBe('one');
    expect(res2).toBe('two');
    expect(executionOrder).toEqual([1, 2]);
  });
});
