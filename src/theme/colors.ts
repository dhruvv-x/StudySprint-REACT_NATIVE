// Kotlin ke Color.kt + Theme.kt (Material slots + ExtraColors) ek hi jagah.

export interface ThemeColors {
  background: string;
  surface: string;
  onBackground: string;
  onSurface: string;
  /** secondary text */
  onSurfaceVariant: string;
  /** chip / neutral container */
  surfaceVariant: string;
  outline: string;
  outlineVariant: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  error: string;
  errorContainer: string;
  // ExtraColors
  overrun: string;
  overrunContainer: string;
  skipped: string;
  skippedContainer: string;
  textTertiary: string;
  subjectColors: string[];
}

export const lightColors: ThemeColors = {
  background: '#F6F5F2', // Paper
  surface: '#FFFFFF',
  onBackground: '#1C1B19',
  onSurface: '#1C1B19',
  onSurfaceVariant: '#6B6760',
  surfaceVariant: '#ECE9E3',
  outline: '#9A958D',
  outlineVariant: '#E3E0DA',
  primary: '#2F6B4F',
  onPrimary: '#FFFFFF',
  primaryContainer: '#E3EFE8',
  onPrimaryContainer: '#173A2A',
  error: '#B2453B',
  errorContainer: '#F5E1DE',
  overrun: '#A86A12',
  overrunContainer: '#F7ECD7',
  skipped: '#B2453B',
  skippedContainer: '#F5E1DE',
  textTertiary: '#9A958D',
  subjectColors: ['#5B7C99', '#7A9E7E', '#C08A5B', '#8E7AA6', '#B5707A', '#6F9A9A'],
};

export const darkColors: ThemeColors = {
  background: '#161614',
  surface: '#201F1D',
  onBackground: '#ECE9E3',
  onSurface: '#ECE9E3',
  onSurfaceVariant: '#A8A39B',
  surfaceVariant: '#2A2927',
  outline: '#7D7971',
  outlineVariant: '#34322F',
  primary: '#7FBF9E',
  onPrimary: '#0F2A1C',
  primaryContainer: '#1F3B2D',
  onPrimaryContainer: '#CFE8DA',
  error: '#E08A80',
  errorContainer: '#3B2220',
  overrun: '#E0A850',
  overrunContainer: '#3A2E17',
  skipped: '#E08A80',
  skippedContainer: '#3B2220',
  textTertiary: '#7D7971',
  subjectColors: ['#86A7C4', '#9CC3A0', '#DDA87B', '#B09CC8', '#D893A0', '#92BDBD'],
};

/** '#RRGGBB' + alpha (0..1) -> 'rgba(r,g,b,a)'. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = Number.parseInt(h.substring(0, 2), 16);
  const g = Number.parseInt(h.substring(2, 4), 16);
  const b = Number.parseInt(h.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
