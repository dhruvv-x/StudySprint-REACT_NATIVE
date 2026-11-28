import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '../data/use-settings';
import { darkColors, lightColors, type ThemeColors } from './colors';

export interface AppTheme {
  colors: ThemeColors;
  isDark: boolean;
}

const lightTheme: AppTheme = { colors: lightColors, isDark: false };
const darkTheme: AppTheme = { colors: darkColors, isDark: true };

const ThemeContext = createContext<AppTheme>(lightTheme);

/** Kotlin ke StudySprintTheme + MainActivity ka themeMode logic. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const { themeMode } = useSettings();
  const system = useColorScheme();

  const theme = useMemo(() => {
    const dark = themeMode === 'SYSTEM' ? system === 'dark' : themeMode === 'DARK';
    return dark ? darkTheme : lightTheme;
  }, [themeMode, system]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** Use: const { colors, isDark } = useAppTheme(); */
export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}
