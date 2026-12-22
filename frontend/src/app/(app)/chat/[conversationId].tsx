import { View } from 'react-native';

import { Text } from '@/components/ui/text';

// Placeholder so links to this route type-check; the pod chat screen replaces it.
export default function Chat() {
  return (
    <View className="flex-1 items-center justify-center bg-background p-6">
      <Text className="text-muted-foreground">Chat is coming soon.</Text>
    </View>
  );
}
