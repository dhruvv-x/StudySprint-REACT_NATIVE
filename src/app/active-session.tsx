// Route: active_session. Kotlin NavHost ka behaviour:
//  - finish/stop -> summary/{id} (ye screen pop hoti hai = replace)
//  - "closed" signal sirf tab maano jab abhi bhi isi screen par ho (purana signal ignore)
import { useRouter } from 'expo-router';
import { useRef } from 'react';

import { ActiveSessionScreen } from '../screens/active-session-screen';

export default function ActiveSessionRoute() {
  const router = useRouter();
  // Summary par ja chuke hain to "closed" purana signal hai.
  const leaving = useRef(false);

  return (
    <ActiveSessionScreen
      onFinished={(sessionId) => {
        if (leaving.current) return;
        leaving.current = true;
        router.replace({ pathname: '/summary/[sessionId]', params: { sessionId: String(sessionId) } });
      }}
      onClosed={() => {
        if (leaving.current) return;
        leaving.current = true;
        if (router.canGoBack()) router.back();
        else router.replace('/home');
      }}
    />
  );
}
