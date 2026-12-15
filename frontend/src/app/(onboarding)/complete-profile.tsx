import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function CompleteProfile() {
  const { signOut } = useAuth();

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h2">Finish your profile</Text>
      <Button variant="ghost" onPress={signOut}>
        <Text>Log out</Text>
      </Button>
    </View>
  );
}
