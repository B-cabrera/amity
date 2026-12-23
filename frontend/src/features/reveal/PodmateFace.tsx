import type { Podmate } from '@amity/validation';

import { Text } from '@/components/ui/text';
import { initial } from '@/features/home/homeView';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';
import { cn } from '@/lib/utils';

type PodmateFaceProps = {
  person: Pick<Podmate, 'firstName' | 'avatar'>;
  className?: string;
};

/** A podmate's photo, or their initial when they have none. */
export function PodmateFace({ person, className }: PodmateFaceProps) {
  return (
    <ProfilePhoto
      className={cn('size-16', className)}
      uri={person.avatar?.url}
      cacheKey={person.avatar?.cacheKey}
      alt={`${person.firstName}'s photo`}
      fallback={<Text className="text-xl text-muted-foreground">{initial(person.firstName)}</Text>}
    />
  );
}
