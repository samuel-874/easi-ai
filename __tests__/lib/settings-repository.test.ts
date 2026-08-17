import { SettingsRepository } from '@/lib/repositories/settings-repository';

const mockDbStore = new Map<string, string>();
const mockDb = {
  getFirstAsync: jest.fn(async (_sql: string, params: any[]) => {
    const key = params[0];
    const val = mockDbStore.get(key);
    return val !== undefined ? { value: val } : null;
  }),
  runAsync: jest.fn(async (_sql: string, params: any[]) => {
    const [key, value] = params;
    mockDbStore.set(key, value);
  }),
};

jest.mock('@/lib/services/database-service', () => ({
  DatabaseService: {
    getInstance: () => ({
      getDatabase: () => mockDb,
    }),
  },
}));

describe('SettingsRepository (lib/repositories/settings-repository.ts)', () => {
  let repo: SettingsRepository;

  beforeEach(() => {
    mockDbStore.clear();
    jest.clearAllMocks();
    repo = new SettingsRepository();
  });

  it('should return defaultValue if setting key is not found', async () => {
    const val = await repo.getSetting('unknown_key', 'fallback_val');
    expect(val).toBe('fallback_val');
  });

  it('should set and get a setting value', async () => {
    await repo.setSetting('theme', 'dark');
    const val = await repo.getSetting('theme', 'system');
    expect(val).toBe('dark');
  });

  it('should return defaultValue if database throws an exception', async () => {
    mockDb.getFirstAsync.mockRejectedValueOnce(new Error('DB Query Error'));
    const val = await repo.getSetting('theme', 'fallback');
    expect(val).toBe('fallback');
  });

  it('should gracefully handle exception during setSetting', async () => {
    mockDb.runAsync.mockRejectedValueOnce(new Error('DB Write Error'));
    await expect(repo.setSetting('theme', 'light')).resolves.not.toThrow();
  });
});
