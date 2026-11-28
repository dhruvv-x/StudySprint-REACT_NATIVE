import { getDatabase } from './db';

export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';

export interface AppSettings {
  breakMinutes: number;
  autoAdvance: boolean;
  dailyGoalMinutes: number;
  themeMode: ThemeMode;
}

export const DEFAULT_SETTINGS: AppSettings = {
  breakMinutes: 5,
  autoAdvance: true,
  dailyGoalMinutes: 120,
  themeMode: 'SYSTEM',
};

const KEYS = {
  breakMinutes: 'break_minutes',
  autoAdvance: 'auto_advance',
  dailyGoalMinutes: 'daily_goal_minutes',
  themeMode: 'theme_mode',
} as const;

const THEME_MODES: ThemeMode[] = ['SYSTEM', 'LIGHT', 'DARK'];

function toInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) ? fallback : n;
}

/**
 * DataStore ki jagah: settings memory mein rehti hain (turant padhi ja sakti hain)
 * aur har badlav SQLite ke `settings` table mein save hota hai.
 * `getSnapshot` / `subscribe` React ke useSyncExternalStore ke liye hain.
 */
export class SettingsStore {
  private current: AppSettings = DEFAULT_SETTINGS;
  private readonly listeners = new Set<() => void>();
  private readonly ready: Promise<void>;

  constructor() {
    this.ready = this.load();
  }

  getSnapshot = (): AppSettings => this.current;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Kotlin ke `settings.first()` jaisa: load khatam hone ke baad taaza settings. */
  async get(): Promise<AppSettings> {
    await this.ready;
    return this.current;
  }

  async setBreakMinutes(minutes: number): Promise<void> {
    await this.set({ breakMinutes: minutes }, KEYS.breakMinutes, String(minutes));
  }

  async setAutoAdvance(enabled: boolean): Promise<void> {
    await this.set({ autoAdvance: enabled }, KEYS.autoAdvance, enabled ? '1' : '0');
  }

  async setDailyGoalMinutes(minutes: number): Promise<void> {
    await this.set({ dailyGoalMinutes: minutes }, KEYS.dailyGoalMinutes, String(minutes));
  }

  async setThemeMode(mode: ThemeMode): Promise<void> {
    await this.set({ themeMode: mode }, KEYS.themeMode, mode);
  }

  private async load(): Promise<void> {
    try {
      const db = await getDatabase();
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
      const map = new Map(rows.map((r) => [r.key, r.value]));
      const theme = map.get(KEYS.themeMode) as ThemeMode | undefined;
      this.current = {
        breakMinutes: toInt(map.get(KEYS.breakMinutes), DEFAULT_SETTINGS.breakMinutes),
        autoAdvance: map.has(KEYS.autoAdvance) ? map.get(KEYS.autoAdvance) === '1' : DEFAULT_SETTINGS.autoAdvance,
        dailyGoalMinutes: toInt(map.get(KEYS.dailyGoalMinutes), DEFAULT_SETTINGS.dailyGoalMinutes),
        themeMode: theme && THEME_MODES.includes(theme) ? theme : DEFAULT_SETTINGS.themeMode,
      };
      this.emit();
    } catch (e) {
      console.warn('[settings] load failed, using defaults', e);
    }
  }

  private async set(patch: Partial<AppSettings>, key: string, value: string): Promise<void> {
    await this.ready;
    this.current = { ...this.current, ...patch };
    this.emit();
    const db = await getDatabase();
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }
}
