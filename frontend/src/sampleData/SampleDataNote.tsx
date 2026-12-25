import { Text } from '@/components/ui/text';

import { sampleData } from './enabled';

// e.g. "pr-37 ae82e25"; set by the preview workflow
const version = process.env.EXPO_PUBLIC_PREVIEW_VERSION;

/** Says on the sign-in screens that this is sample data, and which version. Nothing otherwise. */
export function SampleDataNote() {
  if (!sampleData) return null;

  return (
    <Text variant="muted" className="text-center">
      {`Sample data${version ? ` (${version})` : ''}: any US phone number and any 6-digit code will sign you in. No text is sent.`}
    </Text>
  );
}
