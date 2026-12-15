import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export default function Welcome() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text variant="h1">Amity</Text>
      <Text className="text-muted-foreground">Find your people.</Text>
    </View>
  );
}
