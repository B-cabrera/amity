import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { SampleDataNote } from '@/sampleData/SampleDataNote';

export default function Welcome() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 p-6">
        <View className="flex-1 items-center justify-center gap-4">
          <Text variant="h1">Amity</Text>
          <Text className="text-muted-foreground">Find your people.</Text>
          <SampleDataNote />
        </View>
        <Button size="lg" onPress={() => router.push('/phone')}>
          <Text>Get started</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
