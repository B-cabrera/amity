import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

type SubmitButtonProps = {
  label: string;
  loading: boolean;
  onPress: () => void;
};

export function SubmitButton({ label, loading, onPress }: SubmitButtonProps) {
  return (
    <Button
      size="lg"
      onPress={onPress}
      disabled={loading}
      accessibilityLabel={label}
      accessibilityState={{ disabled: loading, busy: loading }}
    >
      {loading ? <ActivityIndicator className="text-primary-foreground" /> : <Text>{label}</Text>}
    </Button>
  );
}
