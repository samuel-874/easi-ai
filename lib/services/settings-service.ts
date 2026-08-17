import { SettingsRepository } from '../repositories/settings-repository';
import { isBiometricLoginEnabled, setBiometricEnabledFlag } from '../biometrics';

export type AppTheme = 'light' | 'dark';

export class SettingsService {
  private repo = new SettingsRepository();

  public async getTheme(): Promise<AppTheme> {
    const val = await this.repo.getSetting('theme', 'light');
    return val === 'dark' ? 'dark' : 'light';
  }

  public async setTheme(theme: AppTheme): Promise<void> {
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
