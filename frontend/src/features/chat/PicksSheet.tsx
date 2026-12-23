import { PICKS_MAX, type Pod } from '@amity/validation';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSavePicks } from '@/api/podActions';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { MemberPhoto } from './MemberPhoto';
import { currentPicks, pickCandidates, togglePick } from './pod';

type PicksSheetProps = {
  pod: Pod;
  myId: string | undefined;
  visible: boolean;
  onClose: () => void;
};

/** "Pick your people": private picks, saved as they're toggled. */
export function PicksSheet({ pod, myId, visible, onClose }: PicksSheetProps) {
  const savePicks = useSavePicks(pod.id);
  const [atLimit, setAtLimit] = useState(false);
  const picks = currentPicks(pod, myId);
  const candidates = pickCandidates(pod.members, myId);

  const toggle = (userId: string) => {
    const next = togglePick(picks, userId);
    setAtLimit(next === null);
    if (next) savePicks.mutate(next);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
        <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
          <Text className="text-lg font-semibold">Pick your people</Text>
          <Button variant="ghost" size="sm" onPress={onClose}>
            <Text>Done</Text>
          </Button>
        </View>
        <ScrollView contentContainerClassName="gap-4 p-4">
          <Text className="text-sm text-muted-foreground">
            Who would you like to keep in touch with? Your picks are private. When the pod ends,
            only mutual picks are revealed, so nobody ever sees a one-sided pick.
          </Text>
          <Text className="text-sm font-semibold">
            {picks.length} of {Math.min(PICKS_MAX, candidates.length)} picked
          </Text>
          <View className="gap-2">
            {candidates.map((member) => {
              const picked = picks.includes(member.id);
              return (
                <Pressable
                  key={member.id}
                  onPress={() => toggle(member.id)}
                  disabled={!member.introPosted}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: picked, disabled: !member.introPosted }}
                  className={cn(
                    'flex-row items-center gap-3 rounded-2xl border p-3',
                    picked ? 'border-primary bg-primary/10' : 'border-border',
                    !member.introPosted && 'opacity-50',
                  )}
                >
                  <MemberPhoto member={member} className="size-10" />
                  <View className="flex-1">
                    <Text className="font-medium">{member.firstName}</Text>
                    {member.introPosted ? null : (
                      <Text className="text-xs text-muted-foreground">
                        {"Hasn't posted an intro yet"}
                      </Text>
                    )}
                  </View>
                  <View
                    className={cn(
                      'size-6 items-center justify-center rounded-full border-2',
                      picked ? 'border-primary bg-primary' : 'border-border',
                    )}
                  >
                    {picked ? (
                      <Text className="text-xs font-bold text-primary-foreground">✓</Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          {atLimit ? (
            <Text className="text-sm text-muted-foreground">
              You can pick up to {PICKS_MAX} people.
            </Text>
          ) : null}
          {savePicks.isError ? (
            <Text className="text-sm text-destructive">
              {"Couldn't save your picks. Try again."}
            </Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
