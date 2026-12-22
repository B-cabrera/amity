import { api, STYLE_TRAITS_MAX, type EnergyLevel } from '@amity/validation';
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
  canContinueTraits,
  ENERGY_OPTIONS,
  isPickDisabled,
  togglePick,
} from '@/features/onboarding/picks';
import { SaveError } from '@/features/onboarding/SaveError';
import { useSaveStepMutation } from '@/features/onboarding/useSaveStepMutation';
import { OnboardingScreen } from '@/features/profile/OnboardingScreen';

export default function Traits() {
  const { data: profile } = useProfileQuery();
  const { data: catalog } = useCatalogQuery();
  const save = useSaveStepMutation(api.me.saveTraits);

  const [energy, setEnergy] = useState<EnergyLevel | null>(profile?.energy ?? null);
  const [selected, setSelected] = useState<string[]>(profile?.traits ?? []);

  const picked = catalog
    ? availablePicks(
        selected,
        catalog.traits.map((t) => t.slug),
      )
    : selected;
  const canContinue =
    Boolean(catalog) && canContinueTraits(energy, picked.length) && !save.isPending;

  const submit = () => {
    if (energy && canContinue) save.mutate({ energy, traits: picked });
  };

  return (
    <OnboardingScreen
      step="traits"
      title="How would your friends describe you?"
      description="This helps us put together a pod that clicks."
      footer={
        <>
          <SaveError error={save.error} />
          <Button
            size="lg"
            disabled={!canContinue}
            onPress={submit}
            accessibilityState={{ disabled: !canContinue, busy: save.isPending }}
          >
            <Text>{save.isPending ? 'Saving…' : 'Continue'}</Text>
          </Button>
        </>
      }
    >
      <View className="gap-3">
        <View className="gap-1">
          <Text variant="large" role="heading" nativeID="energy-label">
            Energy
          </Text>
          <Text variant="muted">Only used to balance your pod. Never shown.</Text>
        </View>
        <View className="flex-row flex-wrap gap-2" role="radiogroup" aria-labelledby="energy-label">
          {ENERGY_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              kind="radio"
              label={option.label}
              selected={energy === option.value}
              onPress={() => setEnergy(option.value)}
            />
          ))}
        </View>
      </View>

      <View className="gap-3">
        <View className="gap-1">
          <Text variant="large" role="heading">
            Style
          </Text>
          <Text variant="muted">
            Pick 1 to {STYLE_TRAITS_MAX}. {picked.length} of {STYLE_TRAITS_MAX} picked.
          </Text>
        </View>
        <CatalogGate>
          {({ traits }) => (
            <View className="flex-row flex-wrap gap-2">
              {traits.map((trait) => (
                <Chip
                  key={trait.slug}
                  label={trait.name}
                  selected={picked.includes(trait.slug)}
                  disabled={isPickDisabled(picked, trait.slug, STYLE_TRAITS_MAX)}
                  onPress={() => setSelected(togglePick(picked, trait.slug, STYLE_TRAITS_MAX))}
                />
              ))}
            </View>
          )}
        </CatalogGate>
      </View>
    </OnboardingScreen>
  );
}
