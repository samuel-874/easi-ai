import * as SQLite from 'expo-sqlite';

/**
 * Service managing SQLite database initialization and schema migrations.
 */
export class DatabaseService {
  private static instance: DatabaseService;
  private db: SQLite.SQLiteDatabase | null = null;
  private initPromise: Promise<SQLite.SQLiteDatabase> | null = null;
  private transactionQueue: Promise<any> = Promise.resolve();

  private constructor() {}

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * Safe asynchronous initialization of SQLite database and migrations.
   */
  public async initialize(): Promise<SQLite.SQLiteDatabase> {
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      console.log('[EXPO LOG][DATABASE] Initializing local SQLite database...');
      try {
        const db = SQLite.openDatabaseSync('easi_app.db');
        await this.runMigrations(db);
        this.db = db;
        console.log('[EXPO LOG][DATABASE] Local database ready.');
        return db;
      } catch (error) {
        console.error('[EXPO LOG][DATABASE] Error initializing database:', error);
        throw error;
      }
    })();

    return this.initPromise;
  }

  public getDatabase(): SQLite.SQLiteDatabase {
    if (!this.db) {
      // Fallback: open database synchronously if not yet loaded
      console.warn('[EXPO LOG][DATABASE] Database accessed before async init, running fallback sync load.');
      this.db = SQLite.openDatabaseSync('easi_app.db');
    }
    return this.db;
  }

  /**
   * Run an asynchronous database transaction sequentially.
   * Serializes calls so that concurrent callers wait in line and cannot issue nested BEGIN statements.
   */
  public async withTransaction<T>(action: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
    const execute = async () => {
      if (this.initPromise) {
        try {
          await this.initPromise;
        } catch {
          // If init failed, getDatabase will handle fallback
        }
      }
      const db = this.getDatabase();
      let result: T;
      await db.withTransactionAsync(async () => {
        result = await action(db);
      });
      return result!;
    };

    const next = this.transactionQueue.then(execute, execute);
    this.transactionQueue = next.catch(() => {});
    return next;
  }

  private async runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
    let currentVersion = 0;
    try {
      const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      currentVersion = result?.user_version ?? 0;
      console.log('[EXPO LOG][DATABASE] Current user_version PRAGMA:', currentVersion);
    } catch (err) {
      console.error('[EXPO LOG][DATABASE] Failed reading user_version:', err);
    }

    const TARGET_VERSION = 3;
    if (currentVersion >= TARGET_VERSION) {
      console.log('[EXPO LOG][DATABASE] Schema up to date.');
      return;
    }

    await db.withTransactionAsync(async () => {
      if (currentVersion < 1) {
        console.log('[EXPO LOG][DATABASE] Applying migration v1 (schema creation)...');
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
          );

          CREATE TABLE IF NOT EXISTS chat_sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            title TEXT,
            preview TEXT,
            tags TEXT,
            is_archived INTEGER DEFAULT 0,
            deleted_at TEXT,
            created_at TEXT,
            updated_at TEXT
          );

          CREATE TABLE IF NOT EXISTS ai_messages (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            session_id TEXT,
            role TEXT,
            type TEXT,
            content TEXT,
            data TEXT,
            deleted_at TEXT,
            created_at TEXT
          );

          CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            type TEXT,
            name TEXT,
            bank TEXT,
            account_number TEXT,
            amount REAL,
            category TEXT,
            category_icon TEXT,
            category_color TEXT,
            date TEXT,
            date_iso TEXT,
            reference TEXT,
            narration TEXT,
            balance_after REAL,
            status TEXT,
            fee REAL,
            created_at TEXT
          );
        `);
      }

      if (currentVersion < 2) {
        console.log('[EXPO LOG][DATABASE] Applying migration v2 (default settings values)...');
        await db.execAsync(`
          INSERT OR IGNORE INTO settings (key, value) VALUES ('theme', 'light');
          INSERT OR IGNORE INTO settings (key, value) VALUES ('password_free_login_enabled', 'false');
        `);
      }

      if (currentVersion < 3) {
        console.log('[EXPO LOG][DATABASE] Applying migration v3 (banks table creation)...');
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS banks (
            code TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            slug TEXT
          );
        `);
      }

      await db.execAsync(`PRAGMA user_version = ${TARGET_VERSION};`);
      console.log(`[EXPO LOG][DATABASE] Successfully migrated schema to v${TARGET_VERSION}`);
    });
  }
}
