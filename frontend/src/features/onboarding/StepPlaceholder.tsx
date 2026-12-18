import { ONBOARDING_STEPS, type OnboardingStep } from '@amity/validation';
import { router } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';
import { STEP_ROUTES } from './steps';

type StepPlaceholderProps = { step: OnboardingStep; title: string; description: string };

/** Stands in for a step until its screen is built. */
export function StepPlaceholder({ step, title, description }: StepPlaceholderProps) {
  const next = ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + 1];

  return (
    <OnboardingScreen
      step={step}
      title={title}
      description={description}
      footer={
        next ? (
          <Button size="lg" variant="outline" onPress={() => router.push(STEP_ROUTES[next])}>
            <Text>Skip for now</Text>
          </Button>
        ) : null
      }
    >
      <Text variant="muted">This step is coming soon.</Text>
    </OnboardingScreen>
  );
}
