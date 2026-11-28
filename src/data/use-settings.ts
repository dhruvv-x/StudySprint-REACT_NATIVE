import { useSyncExternalStore } from 'react';

import { settingsStore } from '../app-container';
import type { AppSettings } from './settings-store';

/** Settings badalte hi screen apne aap dobara banti hai. */
export function useSettings(): AppSettings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot, settingsStore.getSnapshot);
}
