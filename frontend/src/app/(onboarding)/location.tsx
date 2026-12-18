import { StepPlaceholder } from '@/features/onboarding/StepPlaceholder';

export default function Location() {
  return (
    <StepPlaceholder
      step="location"
      title="Where do you live?"
      description="Only your city is shown to others. Your neighborhood stays private."
    />
  );
}
