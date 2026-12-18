import { View } from 'react-native';

import { useProfileQuery } from '@/api/profile';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function Home() {
  const { signOut } = useAuth();
  const { data: profile } = useProfileQuery();

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h2">Hi {profile?.firstName}</Text>
      {profile?.location?.kind === 'waitlist' ? (
        <Text className="text-center text-muted-foreground">
          {`Amity isn't in ${profile.location.city} yet. We'll let you know when it is.`}
        </Text>
      ) : null}
      <Button variant="ghost" onPress={signOut}>
        <Text>Log out</Text>
      </Button>
    </View>
  );
}
