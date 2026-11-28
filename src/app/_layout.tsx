// Root layout: Stack (Kotlin NavHost jaisa) + Android flash fix.
// Flash ki wajah: Android par transition ke dauran peeche ki window ka default rang (safed) dikhta hai,
// aur default animation fade_from_bottom hoti hai. Isliye: window ka rang theme ke background jaisa +
// seedhi slide_from_right animation + har screen ka apna background.
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { BackHandler, Platform, View } from 'react-native';

// Side-effect import: app start par engine.recover() yahin se chalta hai.
import '../app-container';
import { AppThemeProvider, useAppTheme } from '../theme/theme-provider';

function RootStack() {
  const { colors, isDark } = useAppTheme();
  const router = useRouter();

  // Android system back: har page par pichli screen par jao; Home par app band (false = system default).
  // Active Session ka apna BackHandler (live session mein back band) iske baad register hota hai, isliye pehle chalta hai.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [router]);

  // Android window ka background bhi theme ke saath badle (transition mein safed jhalak nahi aayegi).
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: Platform.OS === 'android' ? 'fade' : 'default',
          animationDuration: 150,
          freezeOnBlur: true,
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="home" options={{ animation: 'fade', animationDuration: 200 }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <RootStack />
    </AppThemeProvider>
  );
}
