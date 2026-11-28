// Route: summary/{sessionId}. Close = pop (Kotlin: popBackStack).
import { useLocalSearchParams, useRouter } from 'expo-router';

import { SummaryScreen } from '../../screens/summary-screen';

export default function SummaryRoute() {
  const router = useRouter();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const id = Number(sessionId);
  if (!Number.isInteger(id)) return null;
  return <SummaryScreen sessionId={id} onClose={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />;
}
