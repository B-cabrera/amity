import type { LinkupAnswer } from '@amity/validation';
import { View } from 'react-native';

import { FormMessage } from '@/components/FormMessage';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { CHECKIN_OPTIONS } from './revealView';

type CheckinStepProps = {
  onAnswer: (answer: LinkupAnswer) => void;
  saving: boolean;
  error: string | null;
};

export function CheckinStep({ onAnswer, saving, error }: CheckinStepProps) {
  return (
    <View className="gap-6">
      <View className="gap-2">
        <Text variant="h3">Did any of you link up?</Text>
        <Text className="text-muted-foreground">
          Answer first, then see who you connected with.
        </Text>
      </View>

      <View className="gap-3">
        {CHECKIN_OPTIONS.map(({ answer, label }) => (
          <Button
            key={answer}
            size="lg"
            variant={answer === 'yes' ? 'default' : 'outline'}
            disabled={saving}
            onPress={() => onAnswer(answer)}
            accessibilityState={{ busy: saving, disabled: saving }}
          >
            <Text>{label}</Text>
          </Button>
        ))}
      </View>

      <FormMessage message={error} />
    </View>
  );
}
