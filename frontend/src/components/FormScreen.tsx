import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';

type FormScreenProps = {
  title: string;
  description: string;
  /** Shown above the scrolling content, e.g. a step counter. */
  header?: ReactNode;
  children: ReactNode;
  /** Sits at the bottom, but scrolls with the form so the keyboard never squeezes the fields. */
  footer?: ReactNode;
};

export function FormScreen({ title, description, header, children, footer }: FormScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {header}
        <ScrollView
          className="flex-1"
          contentContainerClassName="grow gap-6 p-6"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <View className="gap-2">
            <Text variant="h3">{title}</Text>
            <Text className="text-muted-foreground">{description}</Text>
          </View>
          {children}
          {footer ? <View className="mt-auto gap-3">{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
