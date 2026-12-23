import type { Pod } from '@amity/validation';
import { router } from 'expo-router';
import { ActionSheetIOS, Alert, Platform, Pressable } from 'react-native';

import { useLeavePod } from '@/api/podActions';
import { Text } from '@/components/ui/text';

type PodMenuProps = {
  pod: Pod;
  /** Picking opens once the caller has posted their intro. */
  onPick: (() => void) | undefined;
};

const PICK = 'Pick your people';
const LEAVE = 'Leave pod';
const CANCEL = 'Cancel';

/** The header's "•••": pick your people and leave the pod. */
export function PodMenu({ pod, onPick }: PodMenuProps) {
  const leave = useLeavePod(pod.id);

  const confirmLeave = () =>
    Alert.alert(
      'Leave this pod?',
      "You'll leave quietly; nobody is told. This can't be undone, and once you leave you can't pick anyone or be picked.",
      [
        { text: CANCEL, style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () =>
            leave.mutate(undefined, {
              onSuccess: () => router.replace('/home'),
              onError: (error) => Alert.alert("Couldn't leave the pod", error.message),
            }),
        },
      ],
    );

  const choose = (option: string) => {
    if (option === PICK) onPick?.();
    else if (option === LEAVE) confirmLeave();
  };

  const open = () => {
    const options = [...(onPick ? [PICK] : []), LEAVE, CANCEL];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex: options.indexOf(CANCEL),
          destructiveButtonIndex: options.indexOf(LEAVE),
        },
        (index) => choose(options[index]),
      );
    } else {
      Alert.alert(
        'Pod',
        undefined,
        options.map((text) => ({
          text,
          style: text === CANCEL ? 'cancel' : text === LEAVE ? 'destructive' : 'default',
          onPress: () => choose(text),
        })),
      );
    }
  };

  return (
    <Pressable
      onPress={open}
      disabled={leave.isPending}
      accessibilityRole="button"
      accessibilityLabel="Pod options"
      hitSlop={12}
      className="px-1"
    >
      <Text className="text-2xl leading-8 text-primary">•••</Text>
    </Pressable>
  );
}
