import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function Home() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h1">Amity</Text>
      <Text className="text-muted-foreground">Find your people.</Text>
      <Button>
        <Text>Get started</Text>
      </Button>
    </View>
  );
}
