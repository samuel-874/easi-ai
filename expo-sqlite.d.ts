declare module 'expo-sqlite' {
  export interface SQLiteDatabase {
    getFirstAsync<T = any>(sql: string, params?: any[]): Promise<T | null>;
    getAllAsync<T = any>(sql: string, params?: any[]): Promise<T[]>;
    runAsync(sql: string, params?: any[]): Promise<{ lastInsertRowId: number; changes: number }>;
    execAsync(sql: string): Promise<void>;
    withTransactionAsync(action: () => Promise<void>): Promise<void>;
    closeAsync(): Promise<void>;
  }

  export function openDatabaseSync(databaseName: string): SQLiteDatabase;
  export function openDatabaseAsync(databaseName: string): Promise<SQLiteDatabase>;
}
