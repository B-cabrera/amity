import { Stack } from 'expo-router';

export const unstable_settings = { anchor: 'complete-profile' };

export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
