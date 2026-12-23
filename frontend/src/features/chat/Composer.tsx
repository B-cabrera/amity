import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { composerState } from './composerState';

type ComposerProps = {
  onSend: (text: string) => void;
  /** False until the conversation has loaded. */
  ready: boolean;
};

export function Composer({ onSend, ready }: ComposerProps) {
  const [text, setText] = useState('');
  const { canSend, remaining, showRemaining } = composerState(text);
  const enabled = ready && canSend;

  const send = () => {
    if (!enabled) return;
    onSend(text);
    setText('');
  };

  return (
    <View className="flex-row items-end gap-2 border-t border-border bg-background px-3 py-2">
      <View className="flex-1">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Message your pod"
          multiline
          className="max-h-32 min-h-10 rounded-2xl border border-input px-3 py-2 text-base text-foreground"
          placeholderClassName="text-muted-foreground"
          accessibilityLabel="Message"
        />
        {showRemaining ? (
          <Text
            className={cn(
              'pl-3 pt-1 text-xs',
              remaining < 0 ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {remaining < 0 ? `${-remaining} characters over` : `${remaining} characters left`}
          </Text>
        ) : null}
      </View>
      <Button onPress={send} disabled={!enabled} className="rounded-full">
        <Text>Send</Text>
      </Button>
    </View>
  );
}
