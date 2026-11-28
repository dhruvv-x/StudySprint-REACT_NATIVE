import { useRouter } from 'expo-router';

import { CreateSessionScreen } from '../screens/create-session-screen';

export default function CreateSessionRoute() {
  const router = useRouter();
  return (
    <CreateSessionScreen
      onBack={() => router.back()}
      // Kotlin: create_session ko pop karke active_session. replace() wahi karta hai.
      onSessionStarted={() => router.replace('/active-session')}
    />
  );
}
