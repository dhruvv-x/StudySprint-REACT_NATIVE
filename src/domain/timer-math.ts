/**
 * Timer ka saara hisaab yahin hai. Koi timer ya React cheez nahi, isliye test aasaan hai.
 *
 * Asli formula (loop se count nahi hota):
 *   elapsed = accumulatedActiveMs + (agar chal raha hai) (now - lastResumedAt)
 * lastResumedAt === null  ->  session paused hai, elapsed badhta nahi.
 */
export const TimerMath = {
  elapsedMs(accumulatedActiveMs: number, lastResumedAt: number | null, now: number): number {
    const running = lastResumedAt !== null ? Math.max(0, now - lastResumedAt) : 0;
    return accumulatedActiveMs + running;
  },

  /** Negative = planned time se zyada ho chuka (overrun). */
  remainingMs(plannedMs: number, elapsedMs: number): number {
    return plannedMs - elapsedMs;
  },

  /** 0..1. Overrun mein bhi 1 par ruk jaata hai. */
  progress(plannedMs: number, elapsedMs: number): number {
    if (plannedMs <= 0) return 0;
    return Math.min(1, Math.max(0, elapsedMs / plannedMs));
  },

  /**
   * Clock text. Bacha hua time upar ki taraf round hota hai (59.9 s -> "01:00"),
   * taaki "00:00" sirf tab dikhe jab time sach mein khatam ho.
   * Negative (overrun) ho to aage "+" lagta hai, jaise "+02:15".
   */
  formatClock(ms: number): string {
    const overrun = ms < 0;
    const totalSeconds = overrun ? Math.floor(-ms / 1000) : Math.floor((ms + 999) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    const body = hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
    return overrun ? `+${body}` : body;
  },
};
