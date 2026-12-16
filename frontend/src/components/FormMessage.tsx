import { Text } from '@/components/ui/text';

export function FormMessage({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <Text role="alert" accessibilityLiveRegion="polite" className="text-sm text-destructive">
      {message}
    </Text>
  );
}
