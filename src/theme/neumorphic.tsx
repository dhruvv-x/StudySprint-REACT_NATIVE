import { Platform, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { ANDROID_SIMPLE_SHADOWS } from './shadow-config';

import type { AppTheme } from './theme-provider';
import { useAppTheme } from './theme-provider';
import { Radius, Spacing } from './spacing';
import { typography } from './typography';

/**
 * Kotlin ke Neumorphic.kt ka port. Compose mein shadow native canvas par haath se
 * banti thi; yahan React Native ki `boxShadow` style (multiple + inset shadows) use hoti hai.
 */

interface NeuColors {
  light: string;
  dark: string;
}

function neuColors(isDark: boolean): NeuColors {
  return isDark
    ? { light: 'rgba(255, 255, 255, 0.10)', dark: 'rgba(0, 0, 0, 0.70)' }
    : { light: '#FFFFFF', dark: 'rgba(163, 156, 143, 0.35)' };
}

interface RaisedOptions {
  radius?: number;
  elevation?: number;
  fill?: string;
}

/** Ubhra hua (raised): background ke same color par do shadows, light upar-left, dark neeche-right. */
export function neuRaised(theme: AppTheme, options: RaisedOptions = {}): ViewStyle {
  const { radius = Radius.card, elevation = 8, fill = theme.colors.background } = options;
  const c = neuColors(theme.isDark);
  const blur = elevation * 1.5;
  if (Platform.OS === 'android' && ANDROID_SIMPLE_SHADOWS) {
    return {
      backgroundColor: fill,
      borderRadius: radius,
      elevation: Math.max(2, Math.round(elevation / 2)),
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)',
    };
  }
  return {
    backgroundColor: fill,
    borderRadius: radius,
    boxShadow: [
      { offsetX: -elevation, offsetY: -elevation, blurRadius: blur, color: c.light },
      { offsetX: elevation, offsetY: elevation, blurRadius: blur, color: c.dark },
    ],
  };
}

interface InsetOptions {
  radius?: number;
  depth?: number;
  fill?: string;
}

/** Dabi hui (inset) surface: progress track, pressed buttons. */
export function neuInset(theme: AppTheme, options: InsetOptions = {}): ViewStyle {
  const { radius = Radius.control, depth = 5, fill = theme.colors.background } = options;
  const c = neuColors(theme.isDark);
  const blur = depth * 1.5;
  if (Platform.OS === 'android' && ANDROID_SIMPLE_SHADOWS) {
    return {
      backgroundColor: fill,
      borderRadius: radius,
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(0,0,0,0.5)' : 'rgba(163,156,143,0.35)',
    };
  }
  return {
    backgroundColor: fill,
    borderRadius: radius,
    boxShadow: [
      { offsetX: depth, offsetY: depth, blurRadius: blur, color: c.dark, inset: true },
      { offsetX: -depth, offsetY: -depth, blurRadius: blur, color: c.light, inset: true },
    ],
  };
}

interface NeuButtonProps {
  text: string;
  onPress: () => void;
  primary?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Neumorphic button: normal = raised, press karne par = inset.
 * Text hamesha ek hi line mein rehta hai (jaise "Resume").
 */
export function NeuButton({ text, onPress, primary = false, style }: NeuButtonProps) {
  const theme = useAppTheme();
  const textColor = primary ? theme.colors.primary : theme.colors.onBackground;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={text}
      style={({ pressed }) => [
        {
          minHeight: 48,
          paddingHorizontal: Spacing.sm,
          paddingVertical: Spacing.md,
          alignItems: 'center',
          justifyContent: 'center',
        },
        pressed
          ? neuInset(theme, { radius: Radius.control })
          : neuRaised(theme, { radius: Radius.control, elevation: 6 }),
        style,
      ]}
    >
      <Text numberOfLines={1} style={[typography.labelLarge, { color: textColor, textAlign: 'center' }]}>
        {text}
      </Text>
    </Pressable>
  );
}
