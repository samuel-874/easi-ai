import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import { LightColors, DarkColors } from '@/constants/colors';
import { SettingsService, AppTheme } from './services/settings-service';

interface ThemeContextValue {
  theme: AppTheme;
  resolvedTheme: 'light' | 'dark';
  colors: typeof LightColors;
  setTheme: (theme: AppTheme) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const settingsServiceInstance = new SettingsService();

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemColorScheme = useRNColorScheme();
  const [theme, setThemeState] = useState<AppTheme>(() => settingsServiceInstance.getThemeSync());

  useEffect(() => {
    async function initTheme() {
      try {
        const savedTheme = await settingsServiceInstance.getTheme();
        if (savedTheme !== theme) {
          setThemeState(savedTheme);
        }
      } catch (err) {
        console.error('[EXPO LOG][THEME] Failed to load saved theme:', err);
      }
    }
    initTheme();
  }, []);

  const setTheme = useCallback(
    async (newTheme: AppTheme) => {
      setThemeState(newTheme);
      try {
        await settingsServiceInstance.setTheme(newTheme);
        console.log('[EXPO LOG][THEME] Saved theme preference:', newTheme);
      } catch (err) {
        console.error('[EXPO LOG][THEME] Failed to save theme:', err);
      }
    },
    []
  );

  const toggleTheme = useCallback(async () => {
    const nextTheme: AppTheme = theme === 'light' ? 'dark' : 'light';
    await setTheme(nextTheme);
  }, [theme, setTheme]);

  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : theme;

  const colors = resolvedTheme === 'dark' ? DarkColors : LightColors;

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, colors, setTheme, toggleTheme }}>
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
