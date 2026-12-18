import { Pressable } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** `radio` for a pick-one group, `checkbox` for pick-many. */
  kind?: 'checkbox' | 'radio';
  className?: string;
};

export function Chip({
  label,
  selected,
  onPress,
  disabled = false,
  kind = 'checkbox',
  className,
}: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      hitSlop={4}
      className={cn(
        'rounded-full border px-4 py-2 active:opacity-80',
        selected ? 'border-primary bg-primary' : 'border-border bg-background',
        disabled && 'opacity-40',
        className,
      )}
    >
      <Text
        className={cn(
          'text-sm font-medium',
          selected ? 'text-primary-foreground' : 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}
