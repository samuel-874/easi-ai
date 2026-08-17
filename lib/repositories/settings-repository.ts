import { DatabaseService } from '../services/database-service';

export class SettingsRepository {
  private dbService = DatabaseService.getInstance();

  public async getSetting(key: string, defaultValue: string = ''): Promise<string> {
    try {
      const db = this.dbService.getDatabase();
      const row = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM settings WHERE key = ?',
        [key]
      );
      return row ? row.value : defaultValue;
    } catch (e) {
      console.error(`[EXPO LOG][SETTINGS_REPO] Error reading setting "${key}":`, e);
      return defaultValue;
    }
  }

  public async setSetting(key: string, value: string): Promise<void> {
    try {
      const db = this.dbService.getDatabase();
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        [key, value]
      );
    } catch (e) {
      console.error(`[EXPO LOG][SETTINGS_REPO] Error writing setting "${key}":`, e);
    }
  }
}
