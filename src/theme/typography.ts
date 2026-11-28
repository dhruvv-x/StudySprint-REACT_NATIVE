import type { TextStyle } from 'react-native';

// Kotlin ke Type.kt ke saare styles (sp -> RN fontSize, same numbers).
export const typography = {
  headlineLarge: { fontWeight: '600', fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  headlineMedium: { fontWeight: '600', fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  titleLarge: { fontWeight: '600', fontSize: 20, lineHeight: 26 },
  titleMedium: { fontWeight: '500', fontSize: 16, lineHeight: 22 },
  bodyLarge: { fontWeight: '400', fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontWeight: '400', fontSize: 14, lineHeight: 20 },
  labelLarge: { fontWeight: '500', fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMedium: { fontWeight: '500', fontSize: 12, lineHeight: 16, letterSpacing: 0.3 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/** Active session ka bada timer. tabular-nums = digits ki width fix rehti hai. */
export const TimerTextStyle: TextStyle = {
  fontWeight: '300',
  fontSize: 76,
  lineHeight: 84,
  letterSpacing: -1.5,
  fontVariant: ['tabular-nums'],
};

/** Chhote numbers (stats, durations) ke liye. */
export const NumberTextStyle: TextStyle = {
  fontWeight: '600',
  fontSize: 22,
  lineHeight: 28,
  fontVariant: ['tabular-nums'],
};
