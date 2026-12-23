import type { Podmate } from '@amity/validation';

import { Text } from '@/components/ui/text';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';
import { cn } from '@/lib/utils';

type MemberPhotoProps = {
  member: Pick<Podmate, 'firstName' | 'avatar'> | undefined;
  className?: string;
};

/** A podmate's photo, or their initial when they have none. */
export function MemberPhoto({ member, className }: MemberPhotoProps) {
  const name = member?.firstName ?? '';
  return (
    <ProfilePhoto
      uri={member?.avatar?.url}
      cacheKey={member?.avatar?.cacheKey}
      alt={name}
      className={cn('size-8', className)}
      fallback={
        <Text className="text-xs font-semibold text-muted-foreground">
          {name.slice(0, 1).toUpperCase() || '?'}
        </Text>
      }
    />
  );
}
