import { Redirect } from 'expo-router';

export default function Index() {
  // Root index redirects to auth
  return <Redirect href="/(auth)" />;
}
