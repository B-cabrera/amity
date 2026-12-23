import type { Reveal } from '@amity/validation';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

import { PodmateFace } from './PodmateFace';
import {
  connectionTitle,
  groupOthers,
  groupTitle,
  hasConnections,
  noConnectionsCopy,
} from './revealView';

type RevealResultProps = {
  reveal: Reveal;
  selfId: string;
  nextDropAt: string | undefined;
};

export function RevealResult({ reveal, selfId, nextDropAt }: RevealResultProps) {
  if (!hasConnections(reveal)) {
    const copy = noConnectionsCopy(nextDropAt);
    return (
      <View className="gap-2">
        <Text variant="h3">{copy.title}</Text>
        <Text className="text-muted-foreground">{copy.body}</Text>
      </View>
    );
  }

  return (
    <View className="gap-8">
      <Text variant="h3">Your reveal</Text>

      {reveal.connections.map((person) => (
        <View
          key={person.id}
          className="items-center gap-3 rounded-2xl border border-border bg-card p-5"
        >
          <PodmateFace person={person} className="size-24" />
          <Text variant="large" className="text-center text-card-foreground">
            {connectionTitle(person)}
          </Text>
        </View>
      ))}

      {reveal.groups.map((group) => (
        <View
          key={group.id}
          className="items-center gap-3 rounded-2xl border border-border bg-card p-5"
        >
          <View className="flex-row flex-wrap justify-center gap-3">
            {groupOthers(group, selfId).map((person) => (
              <PodmateFace key={person.id} person={person} />
            ))}
          </View>
          <Text variant="large" className="text-center text-card-foreground">
            {groupTitle(group, selfId)}
          </Text>
        </View>
      ))}

      <Text variant="muted" className="text-center">
        You&apos;ll be able to chat soon.
      </Text>
    </View>
  );
}
