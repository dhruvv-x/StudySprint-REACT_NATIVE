import type { TaskAverage } from './models';

/** Suggestion: itne minute rakho, ye `runs` pichhli baar ke average se nikla hai. */
export interface TimeSuggestion {
  minutes: number;
  runs: number;
}

export const MIN_RUNS = 2;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 480;

/**
 * History se time suggestion ka saaf niyam. Koi AI nahi:
 *  1. Task kam se kam MIN_RUNS baar COMPLETED hua ho, warna suggestion nahi.
 *  2. Suggested minutes = average actual time, nearest minute tak round.
 *  3. Result MIN_MINUTES..MAX_MINUTES ke beech rakha jaata hai.
 */
export const TimeSuggestionRules = {
  MIN_RUNS,
  MIN_MINUTES,
  MAX_MINUTES,

  suggest(average: TaskAverage | null | undefined): TimeSuggestion | null {
    if (!average || average.runs < MIN_RUNS) return null;
    const minutes = Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(average.avgActualMs / 60_000)));
    return { minutes, runs: average.runs };
  },
};
