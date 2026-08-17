import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { SettingsRepository } from '../repositories/settings-repository';
import { isBiometricLoginEnabled, setBiometricEnabledFlag } from '../biometrics';

export type AppTheme = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'easi_app_theme';

export class SettingsService {
  private repo = new SettingsRepository();

  public getThemeSync(): AppTheme {
    try {
      if (Platform.OS === 'web') {
        const val = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null;
        if (val === 'light' || val === 'dark' || val === 'system') return val as AppTheme;
      } else {
        const val = SecureStore.getItem(THEME_STORAGE_KEY);
        if (val === 'light' || val === 'dark' || val === 'system') return val as AppTheme;
      }
    } catch (e) {
      console.warn('[SETTINGS_SERVICE] getThemeSync error:', e);
    }
    return 'system';
  }

  public async getTheme(): Promise<AppTheme> {
    try {
      if (Platform.OS === 'web') {
        const val = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null;
        if (val === 'light' || val === 'dark' || val === 'system') return val as AppTheme;
      } else {
        const val = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
        if (val === 'light' || val === 'dark' || val === 'system') return val as AppTheme;
      }
    } catch (e) {
      console.warn('[SETTINGS_SERVICE] getTheme error:', e);
    }

    const val = await this.repo.getSetting('theme', 'system');
    if (val === 'light' || val === 'dark' || val === 'system') {
      return val;
    }
    return 'system';
  }

  public async setTheme(theme: AppTheme): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_STORAGE_KEY, theme);
      } else {
        SecureStore.setItem(THEME_STORAGE_KEY, theme);
        await SecureStore.setItemAsync(THEME_STORAGE_KEY, theme);
      }
    } catch (e) {
      console.warn('[SETTINGS_SERVICE] setTheme error:', e);
    }
    await this.repo.setSetting('theme', theme);
  }

  public async isPasswordFreeLoginEnabled(): Promise<boolean> {
    const secureStoreVal = await isBiometricLoginEnabled();
    if (secureStoreVal) return true;
    const val = await this.repo.getSetting('password_free_login_enabled', 'false');
    return val === 'true';
  }

  public async setPasswordFreeLoginEnabled(enabled: boolean): Promise<void> {
    await this.repo.setSetting('password_free_login_enabled', enabled ? 'true' : 'false');
    await setBiometricEnabledFlag(enabled);
  }
}
