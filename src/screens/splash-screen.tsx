// Kotlin ke SplashScreen.kt ka port. Do kaam ek saath:
//  1. kam se kam MIN_SHOW_MS ka delay
//  2. engine ki recovery khatam hone ka intezaar (safety timeout ke saath)
// Dono ke baad onFinished(hasLiveSession). Session na ho to splash MIN_SHOW_MS par hi khatam.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';

import { engine } from '../app-container';
import { neuRaised } from '../theme/neumorphic';
import { Radius, Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { AppText } from '../ui/components';

/** Splash kam se kam itni der dikhta hai, taaki jhalak na lage. */
const MIN_SHOW_MS = 900;
/** Safety: recovery atak jaye to splash itne ke baad aage badh jaata hai. */
const RECOVERY_TIMEOUT_MS = 3_000;
const FADE_MS = 500;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function SplashScreen({ onFinished }: { onFinished: (hasLiveSession: boolean) => void }) {
  const theme = useAppTheme();
  const alpha = useRef(new Animated.Value(0)).current;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    let cancelled = false;
    Animated.timing(alpha, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();

    void (async () => {
      await Promise.all([delay(MIN_SHOW_MS), engine.awaitRecovery(RECOVERY_TIMEOUT_MS)]);
      if (cancelled) return;
      const current = engine.getState();
      onFinishedRef.current(current.isRunning || current.isPaused);
    })();

    return () => {
      cancelled = true;
    };
  }, [alpha]);

  return (
    <Animated.View
      style={{ flex: 1, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center', opacity: alpha }}
    >
      <View style={{ alignItems: 'center', gap: Spacing.xs }}>
        <View
          style={[
            { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
            neuRaised(theme, { radius: Radius.card, elevation: 10 }),
          ]}
        >
          <MaterialCommunityIcons name="timer-outline" size={40} color={theme.colors.primary} />
        </View>
        <View style={{ height: Spacing.lg }} />
        <AppText variant="headlineLarge">StudySprint</AppText>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          Intelligent Study Session Engine
        </AppText>
      </View>
    </Animated.View>
  );
}
