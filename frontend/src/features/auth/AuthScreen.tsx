import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';

type AuthScreenProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthScreen({ title, description, children }: AuthScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="grow gap-4 p-6" keyboardShouldPersistTaps="handled">
          <View className="gap-2">
            <Text variant="h3">{title}</Text>
            <Text className="text-muted-foreground">{description}</Text>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
