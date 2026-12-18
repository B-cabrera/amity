import { api, INTERESTS_MAX, type CatalogResponse } from '@amity/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { useCatalogQuery } from '@/api/catalog';
import { useProfileQuery } from '@/api/profile';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CatalogGate } from '@/features/onboarding/CatalogGate';
import { Chip } from '@/features/onboarding/Chip';
import {
  availablePicks,
  canContinueInterests,
  INTERESTS_PREVIEW,
  interestsNudge,
  isPickDisabled,
  togglePick,
  visibleInterests,
} from '@/features/onboarding/picks';
import { SaveError } from '@/features/onboarding/SaveError';
import { useSaveStepMutation } from '@/features/onboarding/useSaveStepMutation';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';

type Category = CatalogResponse['categories'][number];

export default function Interests() {
  const { data: profile } = useProfileQuery();
  const { data: catalog } = useCatalogQuery();
  const save = useSaveStepMutation(api.me.saveInterests);

  const [selected, setSelected] = useState<string[]>(profile?.interests ?? []);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  // a retired interest from an earlier save can't be saved again, so it doesn't count
  const picked = catalog
    ? availablePicks(
        selected,
        catalog.categories.flatMap((c) => c.interests.map((i) => i.slug)),
      )
    : selected;
  const canContinue = Boolean(catalog) && canContinueInterests(picked.length) && !save.isPending;
  const nudge = interestsNudge(picked.length);

  const toggle = (slug: string) => setSelected(togglePick(picked, slug, INTERESTS_MAX));
  const toggleExpanded = (slug: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(slug)) next.add(slug);
      return next;
    });

  return (
    <OnboardingScreen
      step="interests"
      title="What are you into?"
      description="Pick 3 to 10. We'll put you with people who share them."
      footer={
        <>
          <SaveError error={save.error} />
          <Button
            size="lg"
            disabled={!canContinue}
            onPress={() => save.mutate({ interests: picked })}
            accessibilityState={{ disabled: !canContinue, busy: save.isPending }}
          >
            <Text>{save.isPending ? 'Saving…' : 'Continue'}</Text>
          </Button>
        </>
      }
    >
      <View className="gap-1" accessibilityLiveRegion="polite">
        <Text
          className="font-medium"
          accessibilityLabel={`${picked.length} of ${INTERESTS_MAX} interests picked`}
        >
          {picked.length} of {INTERESTS_MAX}
        </Text>
        {nudge ? <Text variant="muted">{nudge}</Text> : null}
      </View>

      <CatalogGate>
        {({ categories }) =>
          categories.map((category) => (
            <CategorySection
              key={category.slug}
              category={category}
              picked={picked}
              expanded={expanded.has(category.slug)}
              onToggle={toggle}
              onToggleExpanded={() => toggleExpanded(category.slug)}
            />
          ))
        }
      </CatalogGate>
    </OnboardingScreen>
  );
}

function CategorySection({
  category,
  picked,
  expanded,
  onToggle,
  onToggleExpanded,
}: {
  category: Category;
  picked: string[];
  expanded: boolean;
  onToggle: (slug: string) => void;
  onToggleExpanded: () => void;
}) {
  const shown = visibleInterests(category.interests, picked, expanded);
  const canExpand = category.interests.length > INTERESTS_PREVIEW;

  return (
    <View className="gap-3">
      <Text variant="large" role="heading">
        {category.emoji} {category.name}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {shown.map((interest) => (
          <Chip
            key={interest.slug}
            label={interest.name}
            selected={picked.includes(interest.slug)}
            disabled={isPickDisabled(picked, interest.slug, INTERESTS_MAX)}
            onPress={() => onToggle(interest.slug)}
          />
        ))}
      </View>
      {canExpand ? (
        <Button
          variant="link"
          size="sm"
          className="self-start px-0"
          onPress={onToggleExpanded}
          accessibilityState={{ expanded }}
          accessibilityLabel={`${expanded ? 'Show fewer' : 'Show all'} ${category.name} interests`}
        >
          <Text>{expanded ? 'Show fewer' : `Show all ${category.interests.length}`}</Text>
        </Button>
      ) : null}
    </View>
  );
}
