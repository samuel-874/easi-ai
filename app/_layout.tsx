import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform, StyleSheet } from 'react-native';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { ThemeProvider, useTheme } from '@/lib/theme-context';
import { ToastProvider } from '@/lib/toast-context';
import { ProductTourProvider } from '@/lib/product-tour-context';
import PinSetupModal from '@/components/pin-setup-modal';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import * as NavigationBar from 'expo-navigation-bar';

import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync().catch(() => {});

// ─── Auth Guard ───────────────────────────────────────────────────────────────
function AuthGuard() {
  const { user, isLoading, isUnlocked } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const isIndex = !segments[0] || (segments[0] as string) === 'index';

    if (isIndex) return;

    if (!user) {
      if (!inAuthGroup) {
        router.replace('/(auth)');
      }
    } else {
      if (!isUnlocked) {
        if (!inAuthGroup) {
          router.replace('/(auth)');
        }
      } else {
        if (inAuthGroup) {
          router.replace('/(app)/chat');
        }
      }
    }
  }, [user, isLoading, isUnlocked, segments]);

  return null;
}

// ─── Android Navigation Bar Theming ───────────────────────────────────────────
function AndroidNavBarTheme() {
  const { resolvedTheme, colors } = useTheme();

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(colors.bg).catch(() => {});
      NavigationBar.setButtonStyleAsync(resolvedTheme === 'dark' ? 'light' : 'dark').catch(() => {});
    }
  }, [resolvedTheme, colors.bg]);

  return null;
}

function MainLayout() {
  const { resolvedTheme } = useTheme();

  return (
    <>
      <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
      <AuthGuard />
      <AndroidNavBarTheme />
      <PinSetupModal />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

// ─── Root Layout ──────────────────────────────────────────────────────────────
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <ProductTourProvider>
              <ToastProvider>
                <BottomSheetModalProvider>
                  <MainLayout />
                </BottomSheetModalProvider>
              </ToastProvider>
            </ProductTourProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
