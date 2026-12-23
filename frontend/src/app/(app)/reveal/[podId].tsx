import { useLocalSearchParams } from 'expo-router';

import { RevealScreen } from '@/features/reveal/RevealScreen';

export default function Reveal() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  return <RevealScreen podId={podId} />;
}
