import {
  api,
  BIO_MAX,
  ErrorCode,
  FIRST_NAME_MAX,
  GENDER_SELF_DESCRIBED_MAX,
  GENDERS,
  type Gender,
} from '@amity/validation';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { ApiError } from '@/api/ApiError';
import { useProfileQuery } from '@/api/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { FormMessage } from '@/components/FormMessage';
import { backToStep } from '@/features/onboarding/steps';
import { useSaveStepMutation } from '@/features/onboarding/useSaveStepMutation';
import { birthdateFromIso, formatBirthdateInput } from '@/features/profile/birthdate';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';
import { ProfilePhoto } from '@/features/profile/ProfilePhoto';
import { validateProfileDetails } from '@/features/profile/profileDetails';
import { cn } from '@/lib/utils';

const GENDER_LABELS: Record<Gender, string> = {
  woman: 'Woman',
  man: 'Man',
  nonbinary: 'Nonbinary',
};

export default function About() {
  const { data: profile } = useProfileQuery();
  const save = useSaveStepMutation(api.me.saveAbout);
  const birthdayRef = useRef<TextInputInstance>(null);
  const bioRef = useRef<TextInputInstance>(null);

  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  // the server locks a birthday once it's saved
  const birthdayLocked = Boolean(profile?.birthdate);
  const [birthdate, setBirthdate] = useState(
    profile?.birthdate ? birthdateFromIso(profile.birthdate) : '',
  );
  const [gender, setGender] = useState<Gender | null>(profile?.gender ?? null);
  const [genderSelfDescribed, setGenderSelfDescribed] = useState(
    profile?.genderSelfDescribed ?? '',
  );
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [submitted, setSubmitted] = useState(false);

  const validation = validateProfileDetails({
    firstName,
    birthdate,
    gender,
    genderSelfDescribed,
    bio,
  });
  const errors = submitted && !validation.success ? validation.errors : {};

  const error = save.error;
  const needsPhoto = error instanceof ApiError && error.code === ErrorCode.AvatarRequired;

  const submit = () => {
    setSubmitted(true);
    if (validation.success && !save.isPending) save.mutate(validation.data);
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
            disabled={save.isPending}
            accessibilityState={{ disabled: save.isPending, busy: save.isPending }}
          >
            <Text>{save.isPending ? 'Saving…' : 'Continue'}</Text>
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
          onSubmitEditing={() => (birthdayLocked ? bioRef : birthdayRef).current?.focus()}
          accessibilityLabel="First name"
          aria-labelledby="first-name-label"
          aria-invalid={Boolean(errors.firstName)}
          className={errors.firstName ? 'border-destructive' : undefined}
        />
        <FormMessage message={errors.firstName} />
      </View>

      <View className="gap-2">
        <Label nativeID="birthday-label">Birthday</Label>
        <Input
          ref={birthdayRef}
          value={birthdate}
          onChangeText={(text) => setBirthdate(formatBirthdateInput(text))}
          editable={!birthdayLocked}
          keyboardType="number-pad"
          maxLength={10}
          placeholder="MM/DD/YYYY"
          autoComplete="birthdate-full"
          accessibilityLabel="Birthday"
          aria-labelledby="birthday-label"
          aria-invalid={Boolean(errors.birthdate)}
          className={errors.birthdate ? 'border-destructive' : undefined}
        />
        {birthdayLocked ? (
          <Text variant="muted">Your birthday can’t be changed.</Text>
        ) : (
          <FormMessage message={errors.birthdate} />
        )}
      </View>

      <View className="gap-2">
        <Label nativeID="gender-label">Gender</Label>
        <View
          role="radiogroup"
          accessibilityRole="radiogroup"
          aria-labelledby="gender-label"
          className="flex-row gap-2"
        >
          {GENDERS.map((option) => {
            const selected = gender === option;
            return (
              <Button
                key={option}
                variant={selected ? 'default' : 'outline'}
                className="flex-1"
                onPress={() => setGender(option)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <Text>{GENDER_LABELS[option]}</Text>
              </Button>
            );
          })}
        </View>
        <FormMessage message={errors.gender} />
        <Label nativeID="gender-self-described-label">Describe your gender (optional)</Label>
        <Input
          value={genderSelfDescribed}
          onChangeText={setGenderSelfDescribed}
          maxLength={GENDER_SELF_DESCRIBED_MAX}
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => bioRef.current?.focus()}
          accessibilityLabel="Describe your gender, optional"
          aria-labelledby="gender-self-described-label"
          aria-invalid={Boolean(errors.genderSelfDescribed)}
          className={errors.genderSelfDescribed ? 'border-destructive' : undefined}
        />
        <FormMessage message={errors.genderSelfDescribed} />
        <Text variant="muted">Used for matching. Not shown on your profile.</Text>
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
