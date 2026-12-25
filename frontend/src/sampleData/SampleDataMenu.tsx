import { useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { sampleServer } from './index';
import { SCENARIOS, type Scenario } from './server';

/** Jumps between the situations Home can be in. Only rendered in sample-data mode. */
export function SampleDataMenu() {
  const queryClient = useQueryClient();

  const show = (scenario: Scenario) => {
    sampleServer.setScenario(scenario);
    void queryClient.invalidateQueries({ queryKey: queryKeys.me.all });
  };

  return (
    <View className="gap-3 rounded-2xl border border-dashed border-border p-4">
      <Text variant="muted">Sample data. Nobody here is real and nothing is saved. Show:</Text>
      <View className="flex-row flex-wrap gap-2">
        {SCENARIOS.map(({ key, label }) => (
          <Button key={key} variant="outline" size="sm" onPress={() => show(key)}>
            <Text>{label}</Text>
          </Button>
        ))}
      </View>
    </View>
  );
}
