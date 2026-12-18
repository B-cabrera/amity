import { api, saveLocationSchema, WAITLIST_CITY_MAX, type Neighborhood } from '@amity/validation';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/ApiError';
import { useProfileQuery } from '@/api/profile';
import { useAuth } from '@/auth/AuthProvider';
import { FormMessage } from '@/components/FormMessage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { neighborhoodLabel, searchNeighborhoods } from '@/features/onboarding/neighborhoodSearch';
import { stepNumber, TOTAL_STEPS } from '@/features/onboarding/steps';
import { useSaveStepMutation } from '@/features/onboarding/useSaveStepMutation';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';
import { cn } from '@/lib/utils';

const TITLE = 'Where do you live?';
const DESCRIPTION = 'Only your city is shown to others. Your neighborhood stays private.';

export default function Location() {
  const { data: profile } = useProfileQuery();
  const save = useSaveStepMutation(api.me.saveLocation);

  const [mode, setMode] = useState<'list' | 'waitlist'>(
    profile?.location?.kind === 'waitlist' ? 'waitlist' : 'list',
  );
  const [neighborhood, setNeighborhood] = useState<string | null>(
    profile?.location?.kind === 'neighborhood' ? profile.location.neighborhood : null,
  );
  const [city, setCity] = useState(
    profile?.location?.kind === 'waitlist' ? profile.location.city : '',
  );

  const switchMode = (next: 'list' | 'waitlist') => {
    save.reset();
    setMode(next);
  };

  const error = save.error;
  const messages = (
    <>
      <FormMessage message={error?.message} />
      {error instanceof ApiError
        ? error.validationErrors.map((message) => <FormMessage key={message} message={message} />)
        : null}
    </>
  );

  return mode === 'list' ? (
    <NeighborhoodList
      selected={neighborhood}
      onSelect={setNeighborhood}
      messages={messages}
      saving={save.isPending}
      onFinish={() => {
        if (neighborhood && !save.isPending) save.mutate({ kind: 'neighborhood', neighborhood });
      }}
      onWaitlist={() => switchMode('waitlist')}
    />
  ) : (
    <WaitlistForm
      city={city}
      onChangeCity={setCity}
      messages={messages}
      saving={save.isPending}
      onJoin={(body) => {
        if (!save.isPending) save.mutate(body);
      }}
      onBack={() => switchMode('list')}
    />
  );
}

type NeighborhoodListProps = {
  selected: string | null;
  onSelect: (slug: string) => void;
  messages: React.ReactNode;
  saving: boolean;
  onFinish: () => void;
  onWaitlist: () => void;
};

/** The list is the screen's scroller, so it isn't nested inside the form's ScrollView. */
function NeighborhoodList({
  selected,
  onSelect,
  messages,
  saving,
  onFinish,
  onWaitlist,
}: NeighborhoodListProps) {
  const { signOut } = useAuth();
  const [query, setQuery] = useState('');
  const sections = useMemo(() => searchNeighborhoods(query), [query]);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-row items-center justify-between px-4 pt-2">
          <Text variant="muted">
            Step {stepNumber('location')} of {TOTAL_STEPS}
          </Text>
          <Button variant="ghost" size="sm" onPress={signOut} accessibilityHint="Signs you out">
            <Text>Log out</Text>
          </Button>
        </View>

        <SectionList
          className="flex-1"
          contentContainerClassName="px-6 pb-4"
          sections={sections}
          keyExtractor={(item) => item.slug}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          stickySectionHeadersEnabled={false}
          extraData={selected}
          ListHeaderComponent={
            <View className="gap-4 pb-2 pt-4">
              <View className="gap-2">
                <Text variant="h3">{TITLE}</Text>
                <Text className="text-muted-foreground">{DESCRIPTION}</Text>
              </View>
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder="Search neighborhoods or cities"
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="search"
                accessibilityLabel="Search neighborhoods or cities"
              />
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text variant="small" className="bg-background pb-1 pt-4 text-muted-foreground">
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <NeighborhoodRow
              neighborhood={item}
              selected={item.slug === selected}
              onPress={() => onSelect(item.slug)}
            />
          )}
          ListEmptyComponent={
            <Text className="py-6 text-center text-muted-foreground">
              No neighborhoods match “{query.trim()}”.
            </Text>
          }
          ListFooterComponent={
            <Button variant="link" className="mt-4 self-start px-0" onPress={onWaitlist}>
              <Text>Not in the Seattle area?</Text>
            </Button>
          }
        />

        <View className="gap-3 px-6 pb-4 pt-2">
          {messages}
          <Button
            size="lg"
            onPress={onFinish}
            disabled={!selected || saving}
            accessibilityState={{ disabled: !selected || saving, busy: saving }}
          >
            <Text>{saving ? 'Saving…' : 'Finish'}</Text>
          </Button>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function NeighborhoodRow({
  neighborhood,
  selected,
  onPress,
}: {
  neighborhood: Neighborhood;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={neighborhoodLabel(neighborhood)}
      onPress={onPress}
      className={cn(
        'mt-2 min-h-11 flex-row items-center justify-between rounded-md border px-3 py-2',
        selected ? 'border-primary bg-primary/10' : 'border-border bg-background active:bg-accent',
      )}
    >
      <Text className={cn('flex-1', selected && 'font-medium')}>
        {neighborhoodLabel(neighborhood)}
      </Text>
      {selected ? (
        <Text className="ml-2 font-semibold text-primary" accessibilityElementsHidden>
          ✓
        </Text>
      ) : null}
    </Pressable>
  );
}

type WaitlistFormProps = {
  city: string;
  onChangeCity: (city: string) => void;
  messages: React.ReactNode;
  saving: boolean;
  onJoin: (body: { kind: 'waitlist'; city: string }) => void;
  onBack: () => void;
};

function WaitlistForm({ city, onChangeCity, messages, saving, onJoin, onBack }: WaitlistFormProps) {
  const [submitted, setSubmitted] = useState(false);

  const parsed = saveLocationSchema.safeParse({ kind: 'waitlist', city });
  const cityError = submitted && !parsed.success ? parsed.error.issues[0]?.message : undefined;

  const submit = () => {
    setSubmitted(true);
    if (parsed.success && parsed.data.kind === 'waitlist') onJoin(parsed.data);
  };

  return (
    <OnboardingScreen
      step="location"
      title={TITLE}
      description={DESCRIPTION}
      footer={
        <>
          {messages}
          <Button
            size="lg"
            onPress={submit}
            disabled={saving}
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            <Text>{saving ? 'Saving…' : 'Join the waitlist'}</Text>
          </Button>
          <Button variant="link" onPress={onBack}>
            <Text>Back to neighborhoods</Text>
          </Button>
        </>
      }
    >
      <Text className="text-muted-foreground">
        Amity isn’t in every city yet. Tell us where you live and we’ll let you know when it is.
      </Text>
      <View className="gap-2">
        <Label nativeID="waitlist-city-label">Your city</Label>
        <Input
          value={city}
          onChangeText={onChangeCity}
          maxLength={WAITLIST_CITY_MAX}
          placeholder="Your city"
          autoCapitalize="words"
          textContentType="addressCity"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={submit}
          accessibilityLabel="Your city"
          aria-labelledby="waitlist-city-label"
          aria-invalid={Boolean(cityError)}
          className={cityError ? 'border-destructive' : undefined}
        />
        <FormMessage message={cityError} />
      </View>
    </OnboardingScreen>
  );
}
