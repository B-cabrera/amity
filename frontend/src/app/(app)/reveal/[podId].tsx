import { View } from 'react-native';

import { Text } from '@/components/ui/text';

// Placeholder so links to this route type-check; the reveal screen replaces it.
export default function Reveal() {
  return (
    <View className="flex-1 items-center justify-center bg-background p-6">
      <Text className="text-muted-foreground">Your reveal is coming soon.</Text>
    </View>
  );
}
