import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

type Props = {
  step: number;
  totalSteps: number;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
};

export function OnboardingScreen({
  step,
  totalSteps,
  title,
  description,
  children,
  footer,
}: Props) {
  const { signOut } = useAuth();

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-row items-center justify-between px-4 pt-2">
          <Text variant="muted">
            Step {step} of {totalSteps}
          </Text>
          <Button variant="ghost" size="sm" onPress={signOut} accessibilityHint="Signs you out">
            <Text>Log out</Text>
          </Button>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="grow gap-6 px-6 pb-6 pt-4"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <View className="gap-2">
            <Text variant="h3">{title}</Text>
            <Text className="text-muted-foreground">{description}</Text>
          </View>
          {children}
        </ScrollView>

        <View className="gap-3 px-6 pb-4 pt-2">{footer}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function FormMessage({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Text className="text-sm text-destructive" role="alert" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}
