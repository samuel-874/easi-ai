import { Stack } from 'expo-router';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import AppLoadingSkeleton from '@/components/app-loading-skeleton';

export default function AppLayout() {
  const { profile } = useAuth();
  const { colors } = useTheme();

  if (profile === null) {
    return <AppLoadingSkeleton />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  );
}
