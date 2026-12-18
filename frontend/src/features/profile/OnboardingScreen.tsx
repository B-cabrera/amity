import type { OnboardingStep } from '@amity/validation';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { stepNumber, TOTAL_STEPS } from '@/features/onboarding/steps';

type OnboardingScreenProps = Omit<ComponentProps<typeof FormScreen>, 'header'> & {
  step: OnboardingStep;
};

export function OnboardingScreen({ step, ...screen }: OnboardingScreenProps) {
  const { signOut } = useAuth();

  return (
    <FormScreen
      {...screen}
      header={
        <View className="flex-row items-center justify-between px-4 pt-2">
          <Text variant="muted">
            Step {stepNumber(step)} of {TOTAL_STEPS}
          </Text>
          <Button variant="ghost" size="sm" onPress={signOut} accessibilityHint="Signs you out">
            <Text>Log out</Text>
          </Button>
        </View>
      }
    />
  );
}
