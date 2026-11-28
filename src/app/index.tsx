// Route: splash (startDestination). Kotlin NavHost ka behaviour:
//   Splash -> Home (splash pop). Adhoora session wapas mila ho to Home ke upar seedha Active bhi (back = Home).
import { useRouter } from 'expo-router';
import { useRef } from 'react';

import { SplashScreen } from '../screens/splash-screen';

export default function SplashRoute() {
  const router = useRouter();
  const done = useRef(false);

  return (
    <SplashScreen
      onFinished={(hasLiveSession) => {
        if (done.current) return;
        done.current = true;
        router.replace('/home');
        if (hasLiveSession) router.push('/active-session');
      }}
    />
  );
}
