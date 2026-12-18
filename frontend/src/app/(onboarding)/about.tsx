import { BIO_MAX, ErrorCode, FIRST_NAME_MAX } from '@amity/validation';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { ApiError } from '@/api/ApiError';
import { useCompleteProfileMutation, useProfileQuery } from '@/api/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { FormMessage } from '@/components/FormMessage';
import { backToStep } from '@/features/onboarding/steps';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';
import { validateProfileDetails } from '@/features/profile/profileDetails';
import { cn } from '@/lib/utils';

export default function About() {
  const { data: profile } = useProfileQuery();
  const complete = useCompleteProfileMutation();
  const bioRef = useRef<TextInputInstance>(null);

  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [submitted, setSubmitted] = useState(false);

  const validation = validateProfileDetails({ firstName, bio });
  const errors = submitted && !validation.success ? validation.errors : {};

  const error = complete.error;
  const needsPhoto = error instanceof ApiError && error.code === ErrorCode.AvatarRequired;

  const submit = () => {
    setSubmitted(true);
    if (validation.success && !complete.isPending) complete.mutate(validation.data);
  };

  return (
    <OnboardingScreen
      step="about"
      title="About you"
      description="Tell people a little about yourself."
      footer={
        <>
          <FormMessage message={error?.message} />
          {error instanceof ApiError
            ? error.validationErrors.map((message) => (
                <FormMessage key={message} message={message} />
              ))
            : null}
          {needsPhoto ? (
            <Button variant="outline" onPress={() => backToStep('photo')}>
              <Text>Add a photo</Text>
            </Button>
          ) : null}
          <Button
            size="lg"
            onPress={submit}
            disabled={complete.isPending}
            accessibilityState={{ disabled: complete.isPending, busy: complete.isPending }}
          >
            <Text>{complete.isPending ? 'Saving…' : 'Finish'}</Text>
          </Button>
        </>
      }
    >
      <View className="flex-row items-center gap-4">
        <ProfilePhoto
          uri={profile?.avatar?.url}
          cacheKey={profile?.avatar?.cacheKey}
          alt="Your profile photo"
          className="size-16 border border-border"
          fallback={<Text className="text-muted-foreground">You</Text>}
        />
        <Button variant="link" className="px-0" onPress={() => backToStep('photo')}>
          <Text>Change photo</Text>
        </Button>
      </View>

      <View className="gap-2">
        <Label nativeID="first-name-label">First name</Label>
        <Input
          value={firstName}
          onChangeText={setFirstName}
          maxLength={FIRST_NAME_MAX}
          placeholder="Your first name"
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => bioRef.current?.focus()}
          accessibilityLabel="First name"
          aria-labelledby="first-name-label"
          aria-invalid={Boolean(errors.firstName)}
          className={errors.firstName ? 'border-destructive' : undefined}
        />
        <FormMessage message={errors.firstName} />
      </View>

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Label nativeID="bio-label">Bio (optional)</Label>
          <Text variant="muted" accessibilityLabel={`${bio.length} of ${BIO_MAX} characters used`}>
            {bio.length}/{BIO_MAX}
          </Text>
        </View>
        <Textarea
          ref={bioRef}
          value={bio}
          onChangeText={setBio}
          maxLength={BIO_MAX}
          placeholder="What do you like to do with friends?"
          accessibilityLabel="Bio, optional"
          aria-labelledby="bio-label"
          aria-invalid={Boolean(errors.bio)}
          className={cn('min-h-28', errors.bio && 'border-destructive')}
        />
        <FormMessage message={errors.bio} />
      </View>
    </OnboardingScreen>
  );
}
