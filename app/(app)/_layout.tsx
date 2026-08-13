import { Stack } from 'expo-router';
import { Colors } from '@/constants/colors';
import { useAuth } from '@/lib/auth-context';
import AppLoadingSkeleton from '@/components/app-loading-skeleton';

export default function AppLayout() {
  const { profile } = useAuth();

  if (profile === null) {
    return <AppLoadingSkeleton />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.bg },
      }}
    />
  );
}
