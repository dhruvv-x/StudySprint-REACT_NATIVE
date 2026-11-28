import { useRouter } from 'expo-router';

import { HomeScreen } from '../screens/home-screen';

export default function HomeRoute() {
  const router = useRouter();
  return (
    <HomeScreen
      onPlanSession={() => router.push('/create-session')}
      onOpenSubjects={() => router.push('/subjects')}
      onOpenActive={() => router.push('/active-session')}
      onOpenSummary={(sessionId) =>
        router.push({ pathname: '/summary/[sessionId]', params: { sessionId: String(sessionId) } })
      }
      onOpenHistory={() => router.push('/history')}
      onOpenAnalytics={() => router.push('/analytics')}
      onOpenSettings={() => router.push('/settings')}
    />
  );
}
