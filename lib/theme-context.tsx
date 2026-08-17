import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { LightColors, DarkColors } from '@/constants/colors';
import { SettingsService, AppTheme } from './services/settings-service';

interface ThemeContextValue {
  theme: AppTheme;
  colors: typeof LightColors;
  setTheme: (theme: AppTheme) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>('light');
  const [settingsService] = useState(() => new SettingsService());

  useEffect(() => {
    async function initTheme() {
      try {
        const savedTheme = await settingsService.getTheme();
        setThemeState(savedTheme);
      } catch (err) {
        console.error('[EXPO LOG][THEME] Failed to load saved theme:', err);
      }
    }
    initTheme();
  }, [settingsService]);

  const setTheme = useCallback(
    async (newTheme: AppTheme) => {
      setThemeState(newTheme);
      try {
        await settingsService.setTheme(newTheme);
        console.log('[EXPO LOG][THEME] Saved theme preference:', newTheme);
      } catch (err) {
        console.error('[EXPO LOG][THEME] Failed to save theme:', err);
      }
    },
    [settingsService]
  );

  const toggleTheme = useCallback(async () => {
    const nextTheme: AppTheme = theme === 'light' ? 'dark' : 'light';
    await setTheme(nextTheme);
  }, [theme, setTheme]);

  const colors = theme === 'dark' ? DarkColors : LightColors;

  return (
    <ThemeContext.Provider value={{ theme, colors, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
