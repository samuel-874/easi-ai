import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useAuth } from '@/lib/auth-context';
import SplashScreenView from '@/components/splash-screen';

export default function RootIndex() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Hide native splash screen as soon as custom splash screen component mounts
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (isLoading) return;

    if (user) {
      router.replace('/(app)/chat');
    } else {
      router.replace('/(auth)');
    }
  }, [user, isLoading, router]);

  return <SplashScreenView />;
}

