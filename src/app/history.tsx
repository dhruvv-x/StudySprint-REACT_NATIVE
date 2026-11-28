// Route: history. Back = pop, row tap = summary/{id} push (Kotlin: navigate("summary/$id")).
import { useRouter } from 'expo-router';

import { HistoryScreen } from '../screens/history-screen';

export default function HistoryRoute() {
  const router = useRouter();
  return (
    <HistoryScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
      onOpenSummary={(sessionId) =>
        router.push({ pathname: '/summary/[sessionId]', params: { sessionId: String(sessionId) } })
      }
    />
  );
}
