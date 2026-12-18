import { Stack } from 'expo-router';

export const unstable_settings = { anchor: 'photo' };

export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
