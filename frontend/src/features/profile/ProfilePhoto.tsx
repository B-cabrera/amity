import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { cn } from '@/lib/utils';

type ProfilePhotoProps = {
  /** A local file or a signed URL. Signed URLs change on every fetch, so pass `cacheKey` too. */
  uri?: string;
  cacheKey?: string;
  alt: string;
  fallback: ReactNode;
  className?: string;
};

export function ProfilePhoto({ uri, cacheKey, alt, fallback, className }: ProfilePhotoProps) {
  return (
    <View
      className={cn('items-center justify-center overflow-hidden rounded-full bg-muted', className)}
    >
      {fallback}
      {uri ? (
        <Image
          source={{ uri, cacheKey }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          accessibilityLabel={alt}
        />
      ) : null}
    </View>
  );
}
