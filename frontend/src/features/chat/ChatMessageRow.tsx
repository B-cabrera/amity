import type { Podmate } from '@amity/validation';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { formatTimestamp, type ChatRow } from './grouping';
import type { ChatMessage } from './messageCache';
import { MemberPhoto } from './MemberPhoto';

type ChatMessageRowProps = {
  row: ChatRow;
  sender: Podmate | undefined;
  onRetry: (message: ChatMessage) => void;
};

export const ChatMessageRow = memo(function ChatMessageRow({
  row,
  sender,
  onRetry,
}: ChatMessageRowProps) {
  const { message, mine, startsGroup, endsGroup, showTime } = row;

  return (
    <View className={cn('px-3', startsGroup ? 'pt-3' : 'pt-0.5')}>
      {showTime ? (
        <Text className="pb-2 text-center text-xs text-muted-foreground">
          {formatTimestamp(message.createdAt)}
        </Text>
      ) : null}
      {message.kind === 'system' ? (
        <Text className="px-6 text-center text-sm text-muted-foreground">{message.body}</Text>
      ) : message.kind === 'prompt' ? (
        <PromptCard body={message.body} />
      ) : mine ? (
        <OwnMessage message={message} endsGroup={endsGroup} onRetry={onRetry} />
      ) : (
        <View className="flex-row items-end gap-2">
          <View className="w-8">{endsGroup ? <MemberPhoto member={sender} /> : null}</View>
          <View className="max-w-[75%] items-start gap-0.5">
            {startsGroup ? (
              <Text className="pl-3 text-xs text-muted-foreground">
                {sender?.firstName ?? 'Former member'}
              </Text>
            ) : null}
            {message.kind === 'intro' ? <IntroLabel className="pl-3" /> : null}
            <View
              className={cn('rounded-2xl bg-secondary px-3 py-2', endsGroup && 'rounded-bl-md')}
            >
              <Text className="text-secondary-foreground">{message.body}</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
});

function OwnMessage({
  message,
  endsGroup,
  onRetry,
}: {
  message: ChatMessage;
  endsGroup: boolean;
  onRetry: (message: ChatMessage) => void;
}) {
  const failed = message.status === 'failed';
  return (
    <Pressable
      className="items-end gap-0.5"
      disabled={!failed}
      onPress={() => onRetry(message)}
      accessibilityRole={failed ? 'button' : undefined}
      accessibilityHint={failed ? 'Sends the message again' : undefined}
    >
      {message.kind === 'intro' ? <IntroLabel className="pr-1" /> : null}
      <View
        className={cn(
          'max-w-[75%] rounded-2xl bg-primary px-3 py-2',
          endsGroup && 'rounded-br-md',
          message.status === 'sending' && 'opacity-60',
          failed && 'opacity-60',
        )}
      >
        <Text className="text-primary-foreground">{message.body}</Text>
      </View>
      {failed ? (
        <Text className="pr-1 text-xs text-destructive">Not sent. Tap to retry.</Text>
      ) : message.status === 'sending' ? (
        <Text className="pr-1 text-xs text-muted-foreground">Sending…</Text>
      ) : null}
    </Pressable>
  );
}

function IntroLabel({ className }: { className?: string }) {
  return (
    <Text
      className={cn('text-[11px] font-semibold uppercase tracking-wide text-primary', className)}
    >
      Intro
    </Text>
  );
}

/** The daily icebreaker: a card in the middle, set apart from system notes and bubbles. */
function PromptCard({ body }: { body: string }) {
  return (
    <View className="mx-6 items-center gap-1 rounded-2xl border border-border bg-card px-4 py-3">
      <Text className="text-[11px] font-semibold uppercase tracking-wide text-primary">
        Daily prompt
      </Text>
      <Text className="text-center font-medium text-card-foreground">{body}</Text>
    </View>
  );
}
