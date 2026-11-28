// Kotlin ke SessionEngine.kt ka port. Behavior wahi hai, sirf coroutines ki jagah JS ke tools:
//   Mutex            -> promise-chain queue (runExclusive)
//   StateFlow        -> getState / subscribe (useSyncExternalStore ke liye)
//   SharedFlow       -> subscribeEvents
//   delay + Job      -> setTimeout / setInterval (injectable, taaki tests fake clock chala sakein)
//   collectLatest    -> applyTiming(): timing key badle to purana timeout cancel, naya shuru
//
// Source of truth: DB ke timestamps (accumulatedActiveMs + lastResumedAt). Koi loop time "count" nahi
// karta. Ticker sirf UI refresh karta hai, isliye app kill / background hone par bhi time sahi rehta hai.
import { AdaptiveRules } from '../domain/adaptive-rules';
import type { Segment, Session, SegmentStatus } from '../domain/models';
import { TimerMath } from '../domain/timer-math';
import type { SessionStore } from '../data/session-repository';
import {
  createEngineState,
  IDLE_ENGINE_STATE,
  type EngineState,
  type SessionEvent,
} from './engine-models';

// ---------------------------------------------------------------------------------------------
// Dependencies (interfaces, taaki engine DB aur React Native ke bina bhi chale)
// ---------------------------------------------------------------------------------------------

/** Engine ko task repository se sirf itna chahiye. */
export interface TaskCompleter {
  setCompleted(taskId: number, completed: boolean): Promise<void>;
}

/** Engine ko settings se sirf itna chahiye (Kotlin ka `settingsStore.settings.first()`). */
export type SettingsGetter = () => Promise<{ autoAdvance: boolean }>;

export interface EngineTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export const realTimers: EngineTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

export interface SessionEngineDeps {
  store: SessionStore;
  tasks: TaskCompleter;
  getSettings: SettingsGetter;
  clock?: () => number;
  timers?: EngineTimers;
}

export const TICK_MS = 250;
export const HEARTBEAT_MS = 10_000;
export const TOLERANCE_MS = 1_000;

/** transition timer ko batata hai ki kab tak wait karna hai. Isme koi tick-value nahi, sirf timing ke asli inputs. */
interface TimingKey {
  sessionId: number;
  index: number;
  accumulatedActiveMs: number;
  lastResumedAt: number | null;
  plannedMs: number;
}

const sameKey = (a: TimingKey | null, b: TimingKey | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.sessionId === b.sessionId &&
    a.index === b.index &&
    a.accumulatedActiveMs === b.accumulatedActiveMs &&
    a.lastResumedAt === b.lastResumedAt &&
    a.plannedMs === b.plannedMs);

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e ?? 'Unknown error'));

function withUpdated(segments: Segment[], updates: Segment[]): Segment[] {
  if (updates.length === 0) return segments;
  const byId = new Map(updates.map((u) => [u.id, u]));
  return segments.map((s) => byId.get(s.id) ?? s);
}

/**
 * Study session ka engine. App-scoped (app-container.ts mein ek hi instance).
 *
 * Saare state-changing kaam runExclusive ke andar chalte hain, taaki pause, skip aur
 * auto-advance ek saath aa jayein to bhi state ek-ek karke badle (JS mein await ke beech
 * dusra kaam ghus sakta hai, isliye ye queue zaroori hai).
 */
export class SessionEngine {
  private readonly store: SessionStore;
  private readonly tasks: TaskCompleter;
  private readonly getSettings: SettingsGetter;
  private readonly clock: () => number;
  private readonly timers: EngineTimers;

  // In-memory copy. Sirf runExclusive ke andar padho/badlo.
  private session: Session | null = null;
  private segments: Segment[] = [];
  private recovered = false;
  private overrunNotifiedIndex = -1;

  // Serial queue (Mutex ki jagah). Ye promise kabhi reject nahi hota.
  private queue: Promise<void> = Promise.resolve();

  // Observable state / events / recoveryFinished
  private state: EngineState = IDLE_ENGINE_STATE;
  private readonly stateListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: SessionEvent) => void>();
  private recoveryDone = false;
  private readonly recoveryListeners = new Set<() => void>();

  // Session ke jobs
  private jobsRunning = false;
  private tickHandle: unknown = null;
  private heartbeatHandle: unknown = null;
  private transitionHandle: unknown = null;
  private timing: TimingKey | null = null;
  private appliedKey: TimingKey | null = null;

  constructor(deps: SessionEngineDeps) {
    this.store = deps.store;
    this.tasks = deps.tasks;
    this.getSettings = deps.getSettings;
    this.clock = deps.clock ?? (() => Date.now());
    this.timers = deps.timers ?? realTimers;
  }

  // ------------------------------------------------------------------
  // Observables (UI ke liye)
  // ------------------------------------------------------------------

  /** useSyncExternalStore ka getSnapshot. Jab tak kuch badle nahi, wahi object milta hai. */
  getState = (): EngineState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  };

  subscribeEvents = (listener: (event: SessionEvent) => void): (() => void) => {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  };

  /**
   * false = app start par recover() abhi chal raha hai. true = recovery khatam
   * (session mila ho ya na mila ho, ya fail hui ho). Splash aur Active screen isse
   * jaanti hain ki "idle" ka matlab sach mein "koi session nahi" hai ya "abhi load ho raha hai".
   */
  getRecoveryFinished = (): boolean => this.recoveryDone;

  subscribeRecovery = (listener: () => void): (() => void) => {
    this.recoveryListeners.add(listener);
    return () => {
      this.recoveryListeners.delete(listener);
    };
  };

  /** Splash ke liye: recovery khatam hone ka intezaar, zyada se zyada timeoutMs. true = khatam hui, false = timeout. */
  awaitRecovery(timeoutMs: number): Promise<boolean> {
    if (this.recoveryDone) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let timeout: unknown = null;
      const unsubscribe = this.subscribeRecovery(() => {
        if (!this.recoveryDone) return;
        unsubscribe();
        if (timeout !== null) this.timers.clearTimeout(timeout);
        resolve(true);
      });
      timeout = this.timers.setTimeout(() => {
        unsubscribe();
        resolve(false);
      }, timeoutMs);
    });
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  /**
   * Naya session shuru karta hai aur uska id return karta hai.
   * Pehle koi chalta/adhoora session ho to use abort karta hai.
   * Ye queue mein chalta hai, screen unmount ho jaaye to bhi session aadha nahi banega.
   */
  async start(newSegments: Segment[]): Promise<number> {
    if (newSegments.length === 0) throw new Error('A session needs at least one segment');
    return this.runExclusive(async () => {
      const now = this.clock();
      await this.abortEverythingLocked(now);
      const id = await this.store.createSession(newSegments, now);
      await this.loadLocked(id, false, now);
      this.launchSessionJobs();
      this.emit({ type: 'SegmentStarted', index: 0, label: newSegments[0].label });
      return id;
    });
  }

  pause(): Promise<void> {
    return this.command(() => this.pauseLocked());
  }

  resume(): Promise<void> {
    return this.command(() => this.resumeLocked());
  }

  /** "Done": current segment complete. Task ho to task bhi complete ho jaata hai. */
  completeCurrent(): Promise<void> {
    return this.command(() => this.advanceLocked(this.clock(), 'COMPLETED', false, true));
  }

  /** Skip: segment SKIPPED, task pending hi rehta hai. */
  skipCurrent(): Promise<void> {
    return this.command(() => this.advanceLocked(this.clock(), 'SKIPPED', false, false));
  }

  /** Session beech mein rok do (ABORTED). */
  stop(): Promise<void> {
    return this.command(() => this.abortLocked(this.clock()));
  }

  /** App start par ek baar bulao: adhoora session mile to PAUSED state mein wapas laata hai. */
  recover(): Promise<void> {
    return this.command(async () => {
      try {
        await this.recoverLocked();
      } finally {
        // Chahe session mila, na mila, ya error aaya: UI ko intezaar mein atka nahi rehna.
        this.setRecoveryFinished();
      }
    });
  }

  /** Summary dekh liya: engine ko idle kar do. */
  dismissFinished(): Promise<void> {
    return this.command(async () => {
      const s = this.session;
      if (s !== null && s.status !== 'ACTIVE' && s.status !== 'PAUSED') {
        this.session = null;
        this.segments = [];
        this.recovered = false;
        this.publish(this.clock());
      }
    });
  }

  /** Recovery dialog ka jawab mil gaya (End dabaya ya dialog band kiya). */
  acknowledgeRecovery(): Promise<void> {
    return this.command(async () => {
      if (this.recovered) {
        this.recovered = false;
        this.publish(this.clock());
      }
    });
  }

  /** Abhi tak queue mein jo bhi kaam hai wo pura hone tak intezaar (tests ke kaam aata hai). */
  async idle(): Promise<void> {
    let seen: Promise<void>;
    do {
      seen = this.queue;
      await seen;
    } while (seen !== this.queue);
  }

  /** Sirf timers band karta hai (DB ko nahi chhuta). Tests mein "process death" dikhane ke liye. */
  dispose(): void {
    this.stopSessionJobs();
    this.stateListeners.clear();
    this.eventListeners.clear();
    this.recoveryListeners.clear();
  }

  // ------------------------------------------------------------------
  // Queue aur commands
  // ------------------------------------------------------------------

  private runExclusive<T>(block: () => Promise<T>): Promise<T> {
    const result = this.queue.then(block);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  /** Commands ke error SessionEvent.Error ban kar nikalte hain, caller tak exception nahi jaata. */
  private command(block: () => Promise<void>): Promise<void> {
    return this.runExclusive(block).catch((e) => {
      this.emit({ type: 'Error', message: messageOf(e) || 'Unknown error' });
    });
  }

  /** Background jobs ke liye: ek fail ho to baaki chalte rahein. */
  private guarded(name: string, block: () => Promise<void>): Promise<void> {
    return this.runExclusive(block).catch((e) => {
      this.emit({ type: 'Error', message: `${name}: ${messageOf(e) || 'unknown'}` });
    });
  }

  private emit(event: SessionEvent): void {
    for (const listener of [...this.eventListeners]) {
      try {
        listener(event);
      } catch (e) {
        console.warn('[engine] event listener failed', e);
      }
    }
  }

  private setState(next: EngineState): void {
    const prev = this.state;
    if (
      prev.sessionId === next.sessionId &&
      prev.status === next.status &&
      prev.segments === next.segments &&
      prev.currentIndex === next.currentIndex &&
      prev.segmentElapsedMs === next.segmentElapsedMs &&
      prev.recovered === next.recovered
    ) {
      return; // StateFlow ki tarah: same value par dobara notify nahi.
    }
    this.state = next;
    for (const listener of [...this.stateListeners]) listener();
  }

  private setRecoveryFinished(): void {
    if (this.recoveryDone) return;
    this.recoveryDone = true;
    for (const listener of [...this.recoveryListeners]) listener();
  }

  // ------------------------------------------------------------------
  // Commands (sab runExclusive ke andar)
  // ------------------------------------------------------------------

  private async pauseLocked(): Promise<void> {
    const s = this.session;
    if (s === null || s.status !== 'ACTIVE') return;
    const now = this.clock();
    const current = this.segments[s.currentSegmentIndex];
    if (current === undefined) return;
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, now);

    const paused: Session = { ...s, status: 'PAUSED', accumulatedActiveMs: elapsed, lastResumedAt: null };
    const currentUpdated: Segment = { ...current, actualMs: elapsed };

    await this.store.saveProgress(paused, [currentUpdated]);
    this.session = paused;
    this.segments = withUpdated(this.segments, [currentUpdated]);
    this.publish(now);
    this.emit({ type: 'Paused' });
  }

  private async resumeLocked(): Promise<void> {
    const s = this.session;
    if (s === null || s.status !== 'PAUSED') return;
    const now = this.clock();

    const resumed: Session = { ...s, status: 'ACTIVE', lastResumedAt: now };
    await this.store.saveProgress(resumed, []);
    this.session = resumed;
    this.recovered = false;
    this.publish(now);
    this.emit({ type: 'Resumed' });
  }

  /**
   * Current segment ko COMPLETED ya SKIPPED karke agle par jaata hai.
   * Agla nahi hai to poora session COMPLETED.
   * Hamesha pehle save (await), phir state publish: publish ke baad koi await nahi.
   */
  private async advanceLocked(
    now: number,
    outcome: SegmentStatus,
    auto: boolean,
    markTaskDone: boolean,
  ): Promise<void> {
    const s = this.session;
    if (s === null || (s.status !== 'ACTIVE' && s.status !== 'PAUSED')) return;
    const idx = s.currentSegmentIndex;
    const current = this.segments[idx];
    if (current === undefined) return;
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, now);

    const finishedCurrent: Segment = { ...current, actualMs: elapsed, status: outcome };

    // Adaptive rules: kya agle break par kuch badalna hai?
    const following = this.segments[idx + 1] ?? null;
    const adjustment = AdaptiveRules.adjustAfter(finishedCurrent, outcome, following);

    const droppedBreak: Segment | null =
      adjustment.dropNextBreak && following !== null ? { ...following, actualMs: 0, status: 'SKIPPED' } : null;
    const nextIndex = droppedBreak !== null ? idx + 2 : idx + 1;
    const nextBase = droppedBreak !== null ? (this.segments[nextIndex] ?? null) : following;
    let next: Segment | null = null;
    if (nextBase !== null) {
      const newPlanned = adjustment.newBreakPlannedMs;
      next = { ...nextBase, plannedMs: newPlanned !== null ? newPlanned : nextBase.plannedMs, status: 'ACTIVE' };
    }
    const changedSegments = [finishedCurrent, droppedBreak, next].filter((x): x is Segment => x !== null);

    const newSession: Session =
      next !== null
        ? {
            ...s,
            currentSegmentIndex: nextIndex,
            accumulatedActiveMs: 0,
            // Paused tha to agla segment bhi paused rahe, chal raha tha to chalta rahe.
            lastResumedAt: s.status === 'ACTIVE' ? now : null,
          }
        : { ...s, status: 'COMPLETED', endedAt: now, accumulatedActiveMs: 0, lastResumedAt: null };

    await this.store.saveProgress(newSession, changedSegments);

    const taskId = current.taskId;
    if (markTaskDone && current.type === 'TASK' && taskId !== null) {
      await this.tasks.setCompleted(taskId, true);
    }

    this.session = newSession;
    this.segments = withUpdated(this.segments, changedSegments);
    this.publish(now);

    this.emit(outcome === 'SKIPPED' ? { type: 'SegmentSkipped', index: idx } : { type: 'SegmentFinished', index: idx, auto });
    if (next !== null) {
      const message = adjustment.message;
      if (message !== null) {
        // Ek hi snackbar: badlav ka karan aur agla segment, dono ek saath.
        this.emit({ type: 'ScheduleAdjusted', message: `${message}. Now: ${next.label}` });
      } else {
        this.emit({ type: 'SegmentStarted', index: nextIndex, label: next.label });
      }
    } else {
      this.emit({ type: 'SessionFinished', sessionId: newSession.id });
      this.stopSessionJobs();
    }
  }

  /** Session beech mein roka gaya: current segment SKIPPED (jitna time laga wo saved), session ABORTED. */
  private async abortLocked(now: number): Promise<void> {
    const s = this.session;
    if (s === null || (s.status !== 'ACTIVE' && s.status !== 'PAUSED')) return;
    const current = this.segments[s.currentSegmentIndex];
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, now);

    const changed: Segment[] =
      current !== undefined && current.status === 'ACTIVE'
        ? [{ ...current, actualMs: elapsed, status: 'SKIPPED' }]
        : [];
    const aborted: Session = { ...s, status: 'ABORTED', endedAt: now, accumulatedActiveMs: 0, lastResumedAt: null };

    await this.store.saveProgress(aborted, changed);
    this.session = aborted;
    this.segments = withUpdated(this.segments, changed);
    this.publish(now);
    this.emit({ type: 'SessionAborted', sessionId: aborted.id });
    this.stopSessionJobs();
  }

  // ------------------------------------------------------------------
  // Recovery aur safai
  // ------------------------------------------------------------------

  private async recoverLocked(): Promise<void> {
    if (this.session !== null) return;
    const now = this.clock();
    const stored = await this.store.getActive();
    if (stored === null) return;
    const storedSegments = await this.store.getSegments(stored.id);
    if (storedSegments.length === 0) {
      await this.abortOrphanLocked(stored, now);
      return;
    }

    const idx = Math.min(Math.max(stored.currentSegmentIndex, 0), storedSegments.length - 1);
    const current = storedSegments[idx];

    // ACTIVE tha: app band rehne ka time bhi judta hai, lekin segment ke planned time par cap.
    // PAUSED tha: jo jama tha wahi.
    const elapsed =
      stored.status === 'ACTIVE'
        ? Math.min(
            TimerMath.elapsedMs(stored.accumulatedActiveMs, stored.lastResumedAt, now),
            Math.max(current.plannedMs, stored.accumulatedActiveMs),
          )
        : stored.accumulatedActiveMs;

    const restored: Session = {
      ...stored,
      currentSegmentIndex: idx,
      status: 'PAUSED',
      accumulatedActiveMs: elapsed,
      lastResumedAt: null,
    };
    const restoredCurrent: Segment = { ...current, actualMs: elapsed, status: 'ACTIVE' };

    await this.store.saveProgress(restored, [restoredCurrent]);
    this.session = restored;
    this.segments = withUpdated(storedSegments, [restoredCurrent]);
    this.recovered = true;
    this.publish(now);
    this.launchSessionJobs();
  }

  private async abortEverythingLocked(now: number): Promise<void> {
    await this.abortLocked(now);
    for (;;) {
      const stale = await this.store.getActive();
      if (stale === null) break;
      await this.abortOrphanLocked(stale, now);
    }
  }

  /**
   * Purana adhoora session jo memory mein load nahi hai. Uska time bharosemand nahi
   * (app band thi), isliye 0 maana jaata hai.
   */
  private async abortOrphanLocked(stale: Session, now: number): Promise<void> {
    const storedSegments = await this.store.getSegments(stale.id);
    const fixed: Segment[] = storedSegments
      .filter((s) => s.status === 'ACTIVE')
      .map((s) => ({ ...s, status: 'SKIPPED' as const, actualMs: 0 }));
    const aborted: Session = {
      ...stale,
      status: 'ABORTED',
      endedAt: now,
      accumulatedActiveMs: 0,
      lastResumedAt: null,
    };
    await this.store.saveProgress(aborted, fixed);
  }

  private async loadLocked(id: number, isRecovered: boolean, now: number): Promise<void> {
    const loadedSession = await this.store.getSession(id);
    if (loadedSession === null) throw new Error(`Session ${id} was not found in the database`);
    this.session = loadedSession;
    this.segments = await this.store.getSegments(id);
    this.recovered = isRecovered;
    this.overrunNotifiedIndex = -1;
    this.publish(now);
  }

  // ------------------------------------------------------------------
  // State publish
  // ------------------------------------------------------------------

  private publish(now: number): void {
    const s = this.session;
    if (s === null) {
      this.setState(IDLE_ENGINE_STATE);
      this.timing = null;
      this.applyTiming();
      return;
    }
    const idx = s.currentSegmentIndex;
    const current = this.segments[idx];

    this.setState(
      createEngineState({
        sessionId: s.id,
        status: s.status,
        segments: this.segments,
        currentIndex: idx,
        segmentElapsedMs: TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, now),
        recovered: this.recovered,
      }),
    );
    this.timing =
      s.status === 'ACTIVE' && current !== undefined
        ? {
            sessionId: s.id,
            index: idx,
            accumulatedActiveMs: s.accumulatedActiveMs,
            lastResumedAt: s.lastResumedAt,
            plannedMs: current.plannedMs,
          }
        : null;
    this.applyTiming();
  }

  // ------------------------------------------------------------------
  // Session ke jobs: ticker / transition / heartbeat
  // ------------------------------------------------------------------

  private launchSessionJobs(): void {
    this.stopSessionJobs();
    this.jobsRunning = true;
    this.tickHandle = this.timers.setInterval(() => {
      void this.guarded('ticker', () => this.tick());
    }, TICK_MS);
    this.heartbeatHandle = this.timers.setInterval(() => {
      void this.guarded('persist', () => this.heartbeat());
    }, HEARTBEAT_MS);
    this.applyTiming();
  }

  private stopSessionJobs(): void {
    this.jobsRunning = false;
    if (this.tickHandle !== null) this.timers.clearInterval(this.tickHandle);
    if (this.heartbeatHandle !== null) this.timers.clearInterval(this.heartbeatHandle);
    if (this.transitionHandle !== null) this.timers.clearTimeout(this.transitionHandle);
    this.tickHandle = null;
    this.heartbeatHandle = null;
    this.transitionHandle = null;
    this.appliedKey = null;
  }

  /** ticker: sirf UI refresh. Asli time yahan se nahi nikalta. */
  private async tick(): Promise<void> {
    const s = this.session;
    if (s === null || s.status !== 'ACTIVE') return;
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, this.clock());
    const prev = this.state;
    this.setState(
      createEngineState({
        sessionId: prev.sessionId,
        status: prev.status,
        segments: prev.segments,
        currentIndex: prev.currentIndex,
        segmentElapsedMs: elapsed,
        recovered: prev.recovered,
      }),
    );
  }

  /**
   * transition timer (Kotlin ka collectLatest): timing badalte hi (pause, resume, skip,
   * next segment) purana timeout cancel hota hai aur naye hisaab se naya shuru hota hai.
   * Timing same rahe to kuch nahi hota.
   */
  private applyTiming(): void {
    if (!this.jobsRunning) return;
    const key = this.timing;
    if (sameKey(key, this.appliedKey)) return;

    if (this.transitionHandle !== null) {
      this.timers.clearTimeout(this.transitionHandle);
      this.transitionHandle = null;
    }
    this.appliedKey = key;
    if (key === null) return;

    const elapsed = TimerMath.elapsedMs(key.accumulatedActiveMs, key.lastResumedAt, this.clock());
    const wait = Math.max(0, key.plannedMs - elapsed);
    this.transitionHandle = this.timers.setTimeout(() => {
      this.transitionHandle = null;
      void this.guarded('transition', () => this.onPlannedTimeReached(key));
    }, wait);
  }

  private async onPlannedTimeReached(key: TimingKey): Promise<void> {
    const s = this.session;
    // Intezaar ke dauran kuch badal gaya ho (skip/pause) to ye signal purana hai.
    if (s === null || s.id !== key.sessionId || s.currentSegmentIndex !== key.index || s.status !== 'ACTIVE') return;

    const now = this.clock();
    const planned = this.segments[key.index]?.plannedMs;
    if (planned === undefined) return;
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, now);
    // Timer aur wall-clock mein chhota farq ho sakta hai.
    if (planned - elapsed > TOLERANCE_MS) return;

    const { autoAdvance } = await this.getSettings();
    if (autoAdvance) {
      await this.advanceLocked(now, 'COMPLETED', true, false);
    } else if (this.overrunNotifiedIndex !== key.index) {
      this.overrunNotifiedIndex = key.index;
      this.emit({ type: 'PlannedTimeReached', index: key.index });
    }
  }

  /**
   * heartbeat: har 10 s mein current segment ka actualMs DB mein. Zaroori state
   * (pause/skip/done) commands khud transaction mein save karte hain. Ye sirf isliye hai
   * ki app kill hone par bhi History/analytics mein taaza time dikhe.
   */
  private async heartbeat(): Promise<void> {
    const s = this.session;
    if (s === null || s.status !== 'ACTIVE') return;
    const current = this.segments[s.currentSegmentIndex];
    if (current === undefined) return;
    const elapsed = TimerMath.elapsedMs(s.accumulatedActiveMs, s.lastResumedAt, this.clock());
    const updated: Segment = { ...current, actualMs: elapsed };
    await this.store.updateSegment(updated);
    this.segments = withUpdated(this.segments, [updated]);
  }
}
