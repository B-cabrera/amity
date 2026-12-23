import type { EndedPod } from '@amity/validation';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useRevealQuery } from '@/api/reveal';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { revealQueryState } from '@/features/reveal/revealView';

import { ELAPSED_RETRY_MS } from './countdown';
import { endedPodCopy, needsRevealLookup, revealAction, type RevealLookup } from './homeView';

type EndedPodCardProps = {
  lastPod: EndedPod;
  onSeeReveal: () => void;
  /** Refetches Home; called on a slow beat while the reveal isn't ready. */
  onRefresh: () => void;
};

export function EndedPodCard({ lastPod, onSeeReveal, onRefresh }: EndedPodCardProps) {
  const reveal = useRevealQuery(lastPod.id, { enabled: needsRevealLookup(lastPod) });
  const action = revealAction(lastPod, lookupOf(reveal));
  const copy = endedPodCopy(lastPod);

  // the job that works out the reveal runs on its own clock, so ask again until it's ready
  const waiting = action === 'revealing-soon';
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(onRefresh, ELAPSED_RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting, onRefresh]);

  return (
    <View className="gap-5 rounded-2xl border border-border bg-card p-5">
      <View className="gap-2">
        <Text variant="h4" className="text-card-foreground">
          {copy.title}
        </Text>
        <Text className="text-muted-foreground">{copy.body}</Text>
      </View>

      {action === 'see-reveal' ? (
        <Button size="lg" onPress={onSeeReveal} accessibilityHint="Shows who you connected with">
          <Text>See your reveal</Text>
        </Button>
      ) : null}
      {action === 'revealing-soon' ? (
        <Text variant="muted" accessibilityLiveRegion="polite">
          Revealing soon…
        </Text>
      ) : null}
      {action === 'checking' ? (
        <ActivityIndicator accessibilityLabel="Checking your reveal" />
      ) : null}
    </View>
  );
}

function lookupOf(query: Parameters<typeof revealQueryState>[0]): RevealLookup {
  const state = revealQueryState(query);
  if (state === 'ready') return 'found';
  if (state === 'unavailable') return 'missing';
  return state === 'error' ? 'failed' : 'pending';
}
