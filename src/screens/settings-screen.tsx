// Kotlin ke SettingsScreen.kt ka port.
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ThemeMode } from '../data/settings-store';
import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { AppCard, AppText, SectionHeader } from '../ui/components';
import { AppSwitch, FilterChip, IconButton, MinutesStepper } from '../ui/controls';
import { MAX_BREAK, MAX_GOAL, MIN_BREAK, MIN_GOAL } from '../viewmodels/home-logic';
import { useSettingsViewModel } from '../viewmodels/use-settings-view-model';

const THEME_OPTIONS: { label: string; mode: ThemeMode }[] = [
  { label: 'System', mode: 'SYSTEM' },
  { label: 'Light', mode: 'LIGHT' },
  { label: 'Dark', mode: 'DARK' },
];

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { settings, setBreakMinutes, setAutoAdvance, setDailyGoalMinutes, setThemeMode } = useSettingsViewModel();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.sm,
        paddingBottom: insets.bottom + Spacing.xxl,
        paddingHorizontal: Spacing.screenHorizontal,
        gap: Spacing.xl,
      }}
    >
      <View style={{ gap: Spacing.xs }}>
        <IconButton icon="arrow-left" label="Back" color={colors.onBackground} onPress={onBack} style={{ marginLeft: -12 }} />
        <AppText variant="headlineLarge">Settings</AppText>
      </View>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Session" />
        <AppCard>
          <View style={{ gap: Spacing.xl }}>
            <SettingRow
              title="Auto-advance"
              subtitle="Move to the next segment as soon as the planned time ends. When off, the timer keeps running as overrun."
            >
              <AppSwitch checked={settings.autoAdvance} onChange={setAutoAdvance} label="Auto-advance" />
            </SettingRow>
            <SettingRow title="Break length" subtitle="Default break between tasks in a new session.">
              <MinutesStepper
                value={settings.breakMinutes}
                onValueChange={setBreakMinutes}
                min={MIN_BREAK}
                max={MAX_BREAK}
                step={1}
              />
            </SettingRow>
          </View>
        </AppCard>
      </View>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Goal" />
        <AppCard>
          <SettingRow title="Daily goal" subtitle="Used to measure today's progress on Home.">
            <MinutesStepper
              value={settings.dailyGoalMinutes}
              onValueChange={setDailyGoalMinutes}
              min={MIN_GOAL}
              max={MAX_GOAL}
              step={15}
            />
          </SettingRow>
        </AppCard>
      </View>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Appearance" />
        <AppCard>
          <View style={{ gap: Spacing.md }}>
            <AppText variant="titleMedium" color="onSurface">
              Theme
            </AppText>
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              {THEME_OPTIONS.map((option) => (
                <FilterChip
                  key={option.mode}
                  label={option.label}
                  selected={settings.themeMode === option.mode}
                  onPress={() => setThemeMode(option.mode)}
                />
              ))}
            </View>
          </View>
        </AppCard>
      </View>
    </ScrollView>
  );
}

function SettingRow({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
      <View style={{ flex: 1, gap: Spacing.xs }}>
        <AppText variant="titleMedium" color="onSurface">
          {title}
        </AppText>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          {subtitle}
        </AppText>
      </View>
      {children}
    </View>
  );
}
