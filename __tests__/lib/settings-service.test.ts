import { SettingsService } from '@/lib/services/settings-service';
import * as SecureStore from 'expo-secure-store';

const mockSettingsStore = new Map<string, string>();
jest.mock('@/lib/repositories/settings-repository', () => {
  return {
    SettingsRepository: jest.fn().mockImplementation(() => ({
      getSetting: jest.fn(async (key: string, defaultValue: string = '') => {
        return mockSettingsStore.get(key) ?? defaultValue;
      }),
      setSetting: jest.fn(async (key: string, value: string) => {
        mockSettingsStore.set(key, value);
      }),
    })),
  };
});

describe('Settings Service (lib/services/settings-service.ts)', () => {
  let settingsService: SettingsService;

  beforeEach(() => {
    mockSettingsStore.clear();
    settingsService = new SettingsService();
  });

  describe('Theme Management', () => {
    it('should default to "system" when no theme is set', async () => {
      const theme = await settingsService.getTheme();
      expect(theme).toBe('system');
    });

    it('should get theme synchronously from SecureStore', () => {
      (SecureStore.getItem as jest.Mock).mockReturnValueOnce('dark');
      const theme = settingsService.getThemeSync();
      expect(theme).toBe('dark');
    });

    it('should persist and retrieve custom theme ("dark", "light")', async () => {
      await settingsService.setTheme('dark');
      const theme = await settingsService.getTheme();
      expect(theme).toBe('dark');

      await settingsService.setTheme('light');
      const lightTheme = await settingsService.getTheme();
      expect(lightTheme).toBe('light');
    });
  });

  describe('Password-Free Login Flag', () => {
    it('should correctly toggle and query password-free login setting', async () => {
      await settingsService.setPasswordFreeLoginEnabled(true);
      const isEnabled = await settingsService.isPasswordFreeLoginEnabled();
      expect(isEnabled).toBe(true);

      await settingsService.setPasswordFreeLoginEnabled(false);
      const isDisabled = await settingsService.isPasswordFreeLoginEnabled();
      expect(isDisabled).toBe(false);
    });
  });
});
