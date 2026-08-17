import React, { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useAuth } from '@/lib/auth-context';
import SplashScreenView from '@/components/splash-screen';
import { DatabaseService } from '@/lib/services/database-service';
import { SettingsService } from '@/lib/services/settings-service';
import { checkBiometricSupport, authenticateWithBiometrics } from '@/lib/biometrics';

export default function RootIndex() {
  const { user, isLoading, setUnlocked } = useAuth();
  const router = useRouter();
  const hasExecutedRef = useRef(false);

  useEffect(() => {
    if (isLoading || hasExecutedRef.current) return;
    hasExecutedRef.current = true;

    async function handleAppStartup() {
      console.log('[EXPO LOG][STARTUP] Starting app launch initialization...');
      try {
        // 1. Initialize local SQLite database & migrations
        await DatabaseService.getInstance().initialize();

        // 2. Check local password-free login setting
        const settingsService = new SettingsService();
        const isPasswordFreeEnabled = await settingsService.isPasswordFreeLoginEnabled();

        console.log('[EXPO LOG][STARTUP] User session:', user ? user.id : 'None', 'Password-free enabled:', isPasswordFreeEnabled);

        if (!user) {
          setUnlocked(false);
          router.replace('/(auth)');
          return;
        }

        // 3. User is logged in — check password-free login preference
        if (isPasswordFreeEnabled) {
          const { supported, enrolled, type } = await checkBiometricSupport();
          console.log('[EXPO LOG][STARTUP] Biometric status:', { supported, enrolled, type });

          if (supported && enrolled) {
            const success = await authenticateWithBiometrics(`Verify identity with ${type}`);
            if (success) {
              setUnlocked(true);
              router.replace('/(app)/chat');
              return;
            }
          }
        }

        // 4. Fallback to PIN / auth lock screen if biometrics disabled or cancelled
        setUnlocked(false);
        router.replace('/(auth)');
      } catch (err) {
        console.error('[EXPO LOG][STARTUP] Error during startup sequence:', err);
        setUnlocked(false);
        router.replace('/(auth)');
      } finally {
        SplashScreen.hideAsync().catch(() => {});
      }
    }

    handleAppStartup();
  }, [user, isLoading, setUnlocked, router]);

  return <SplashScreenView />;
}
