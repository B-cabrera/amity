import type { Pod } from '@amity/validation';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { usePostIntro } from '@/api/podActions';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { composerState } from './composerState';
import { MemberPhoto } from './MemberPhoto';
import { formatDeadline, formatTimeLeft, INTROS_TO_STAY, introCount } from './pod';

type IntroGateProps = {
  pod: Pod;
  myId: string | undefined;
  now: number;
};

/** Stands in for the chat until the caller answers the pod's intro prompt. */
export function IntroGate({ pod, myId, now }: IntroGateProps) {
  const [text, setText] = useState('');
  const { post, isPending, error } = usePostIntro(pod.id, pod.conversationId);
  const { canSend, remaining, showRemaining } = composerState(text);
  const timeLeft = formatTimeLeft(pod.introDeadline, now);
  const posted = introCount(pod.members);

  return (
    <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
      <ScrollView
        contentContainerClassName="gap-6 p-6"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View className="items-center gap-3">
          <View className="flex-row">
            {pod.members.map((member, i) => (
              <MemberPhoto
                key={member.id}
                member={member}
                className={cn('size-12 border-2 border-background', i > 0 && '-ml-3')}
              />
            ))}
          </View>
          <Text className="text-center text-lg font-semibold">{pod.headline}</Text>
        </View>

        <View className="gap-2 rounded-2xl border border-border bg-card p-4">
          <Text className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Your intro
          </Text>
          <Text className="text-xl font-semibold text-card-foreground">{pod.introPrompt}</Text>
          <Text className="text-sm text-muted-foreground">
            {timeLeft
              ? `Post by ${formatDeadline(pod.introDeadline, new Date(now))} (${timeLeft}).`
              : 'The intro deadline has passed.'}{' '}
            Your pod needs at least {INTROS_TO_STAY} intros by then to stay together. The chat opens
            once you post yours.
          </Text>
        </View>

        <View className="gap-2">
          <Text className="text-sm font-semibold">
            {posted === 1 ? '1 intro posted' : `${posted} intros posted`}
          </Text>
          {pod.members.map((member) => (
            <View key={member.id} className="flex-row items-center gap-3">
              <MemberPhoto member={member} />
              <Text className="flex-1">
                {member.id === myId ? `${member.firstName} (you)` : member.firstName}
              </Text>
              <Text
                className={cn(
                  'text-sm',
                  member.introPosted ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {member.introPosted ? 'Posted' : 'Not yet'}
              </Text>
            </View>
          ))}
        </View>

        <View className="gap-2">
          <Textarea
            value={text}
            onChangeText={setText}
            placeholder="Write your answer"
            editable={!isPending}
            className="min-h-28"
            accessibilityLabel="Your intro"
          />
          {showRemaining ? (
            <Text
              className={cn(
                'text-xs',
                remaining < 0 ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {remaining < 0 ? `${-remaining} characters over` : `${remaining} characters left`}
            </Text>
          ) : null}
          {error ? (
            <Text className="text-sm text-destructive">
              {error.message || "Couldn't post your intro. Try again."}
            </Text>
          ) : null}
          <Button onPress={() => post(text)} disabled={!canSend || isPending}>
            <Text>{isPending ? 'Posting…' : 'Post intro'}</Text>
          </Button>
          <Text className="text-center text-xs text-muted-foreground">
            Everyone in the pod sees your intro in the chat.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
