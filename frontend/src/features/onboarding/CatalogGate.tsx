import type { CatalogResponse } from '@amity/validation';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useCatalogQuery } from '@/api/catalog';
import { FormMessage } from '@/components/FormMessage';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

/** Shows a spinner while the catalog loads, a retry if it fails, and `children` once it's here. */
export function CatalogGate({ children }: { children: (catalog: CatalogResponse) => ReactNode }) {
  const catalog = useCatalogQuery();

  if (catalog.data) return children(catalog.data);

  if (catalog.isError) {
    return (
      <View className="gap-3">
        <FormMessage message="We couldn't load the choices. Check your connection and try again." />
        <Button
          variant="outline"
          onPress={() => catalog.refetch()}
          disabled={catalog.isFetching}
          accessibilityState={{ disabled: catalog.isFetching, busy: catalog.isFetching }}
        >
          <Text>{catalog.isFetching ? 'Trying again…' : 'Try again'}</Text>
        </Button>
      </View>
    );
  }

  return (
    <View className="items-center py-10" accessibilityLabel="Loading choices">
      <ActivityIndicator />
    </View>
  );
}
