// Route: analytics. Back = pop.
import { useRouter } from 'expo-router';

import { AnalyticsScreen } from '../screens/analytics-screen';

export default function AnalyticsRoute() {
  const router = useRouter();
  return <AnalyticsScreen onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />;
}
