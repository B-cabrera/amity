import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';

import { useProfileQuery } from '@/api/profile';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { FormMessage } from '@/components/FormMessage';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';
import { pickAvatar, type AvatarSource } from '@/features/profile/pickAvatar';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';
import { useUploadAvatarMutation } from '@/features/profile/useUploadAvatarMutation';
import { STEP_ROUTES } from '@/features/onboarding/steps';

export default function AddPhoto() {
  const { data: profile } = useProfileQuery();
  const [progress, setProgress] = useState(0);
  const [pickError, setPickError] = useState<string | null>(null);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const upload = useUploadAvatarMutation({ onProgress: setProgress });

  const saved = profile?.avatar;
  // a failed upload falls back to the photo already on the profile
  const uploading = upload.isError ? undefined : upload.variables?.uri;
  const preview = uploading
    ? { uri: uploading }
    : saved && { uri: saved.url, cacheKey: saved.cacheKey };
  const canContinue = !upload.isPending && (upload.isSuccess || Boolean(saved));

  const choose = async (source: AvatarSource) => {
    setPickError(null);
    setCameraBlocked(false);
    try {
      const result = await pickAvatar(source);
      if (result.status === 'cameraDenied') {
        if (result.canAskAgain) setPickError('Allow camera access to take a photo.');
        else setCameraBlocked(true);
        return;
      }
      if (result.status === 'picked') {
        setProgress(0);
        upload.mutate(result.asset);
      }
    } catch {
      setPickError(
        source === 'camera'
          ? "Couldn't open the camera. Try choosing from your library instead."
          : "Couldn't open your photos. Please try again.",
      );
    }
  };

  return (
    <OnboardingScreen
      step="photo"
      title="Add a profile photo"
      description="A clear photo of your face helps new friends recognize you."
      footer={
        <Button
          size="lg"
          disabled={!canContinue}
          onPress={() => router.push(STEP_ROUTES.about)}
          accessibilityState={{ disabled: !canContinue }}
        >
          <Text>Continue</Text>
        </Button>
      }
    >
      <View className="items-center gap-3">
        <Pressable
          onPress={() => choose('library')}
          disabled={upload.isPending}
          role="button"
          aria-label={preview ? 'Change profile photo' : 'Choose a profile photo'}
          className="rounded-full active:opacity-80"
        >
          <ProfilePhoto
            uri={preview?.uri}
            cacheKey={preview?.cacheKey}
            alt="Your profile photo"
            className="size-40 border border-border"
            fallback={<Text className="text-muted-foreground">Add photo</Text>}
          />
          {upload.isPending ? (
            <View className="absolute inset-0 items-center justify-center rounded-full bg-black/40">
              <ActivityIndicator color="white" />
            </View>
          ) : null}
        </Pressable>

        {upload.isPending ? (
          <UploadProgress fraction={progress} />
        ) : upload.isSuccess ? (
          <Text variant="muted" accessibilityLiveRegion="polite">
            Looking good!
          </Text>
        ) : null}
      </View>

      {upload.isError ? (
        <View className="gap-2">
          <FormMessage message={upload.error.message} />
          <Button
            variant="outline"
            onPress={() => upload.variables && upload.mutate(upload.variables)}
          >
            <Text>Try again</Text>
          </Button>
        </View>
      ) : null}

      {cameraBlocked ? (
        <View className="gap-2">
          <FormMessage message="Camera access is turned off for Amity. Turn it on in Settings, or choose a photo from your library." />
          <Button variant="outline" onPress={() => Linking.openSettings()}>
            <Text>Open Settings</Text>
          </Button>
        </View>
      ) : (
        <FormMessage message={pickError} />
      )}

      <View className="gap-3">
        <Button
          variant="secondary"
          disabled={upload.isPending}
          onPress={() => choose('library')}
          accessibilityState={{ disabled: upload.isPending }}
        >
          <Text>Choose from library</Text>
        </Button>
        <Button
          variant="secondary"
          disabled={upload.isPending}
          onPress={() => choose('camera')}
          accessibilityState={{ disabled: upload.isPending }}
        >
          <Text>Take a photo</Text>
        </Button>
      </View>
    </OnboardingScreen>
  );
}

function UploadProgress({ fraction }: { fraction: number }) {
  const percent = Math.round(fraction * 100);

  return (
    <View
      className="w-40 gap-1"
      role="progressbar"
      aria-label="Uploading photo"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <View className="h-1.5 overflow-hidden rounded-full bg-muted">
        <View className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </View>
      <Text variant="muted" className="text-center">
        Uploading… {percent}%
      </Text>
    </View>
  );
}
