// Kotlin ke SessionEngineTest (13 tests) + RecoveryFlagTest (3 tests) ka port, aur kuch extra engine tests.
// Asli DB ki jagah in-memory FakeStore, asli time ki jagah FakeClock (timers bhi fake), isliye tests turant chalte hain.
// Chalane ke liye:  npx tsx --test src/engine/session-engine.test.ts
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import type { SessionStore } from '../data/session-repository';
import { newSegment, type Segment, type Session } from '../domain/models';
import type { SessionEvent } from './engine-models';
import { SessionEngine, type EngineTimers } from './session-engine';

// ---------------------------------------------------------------- fakes

/** Fake clock + fake timers. advance() time aage badhata hai aur beech ke timers ek-ek karke chalata hai. */
class FakeClock implements EngineTimers {
  now = 1_000_000;
  private nextId = 1;
  private timers = new Map<number, { at: number; every: number | null; fn: () => void }>();

  readonly clock = (): number => this.now;

  setTimeout(fn: () => void, ms: number): unknown {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + ms, every: null, fn });
    return id;
  }
  setInterval(fn: () => void, ms: number): unknown {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + ms, every: ms, fn });
    return id;
  }
  clearTimeout(handle: unknown): void {
    this.timers.delete(handle as number);
  }
  clearInterval(handle: unknown): void {
    this.timers.delete(handle as number);
  }

  /** Sabse pehle chalne wala timer jo `limit` tak due hai. */
  private nextDue(limit: number): [number, { at: number; every: number | null; fn: () => void }] | null {
    let best: [number, { at: number; every: number | null; fn: () => void }] | null = null;
    for (const entry of this.timers) {
      if (entry[1].at <= limit && (best === null || entry[1].at < best[1].at)) best = entry;
    }
    return best;
  }

  async advance(ms: number, settle: () => Promise<void>): Promise<void> {
    const target = this.now + ms;
    for (;;) {
      const due = this.nextDue(target);
      if (due === null) break;
      const [id, timer] = due;
      this.now = Math.max(this.now, timer.at);
      if (timer.every !== null) timer.at += timer.every;
      else this.timers.delete(id);
      timer.fn();
      await settle();
    }
    this.now = target;
    await settle();
  }

  pendingCount(): number {
    return this.timers.size;
  }
}

/** DB jaisa behavior: copies store karta hai, aur har call mein ek asli event-loop turn leta hai (interleaving dikhane ke liye). */
class FakeStore implements SessionStore {
  sessions = new Map<number, Session>();
  segments = new Map<number, Segment>();
  private nextSessionId = 1;
  private nextSegmentId = 1;
  failGetActive = false;
  failSaveProgress = false;
  heartbeatWrites = 0;

  private tick = () => new Promise<void>((r) => setImmediate(r));

  async getActive(): Promise<Session | null> {
    await this.tick();
    if (this.failGetActive) throw new Error('disk error');
    const live = [...this.sessions.values()]
      .filter((s) => s.status === 'ACTIVE' || s.status === 'PAUSED')
      .sort((a, b) => b.startedAt - a.startedAt || b.id - a.id);
    return live[0] ? { ...live[0] } : null;
  }
  async getSession(id: number): Promise<Session | null> {
    await this.tick();
    const s = this.sessions.get(id);
    return s ? { ...s } : null;
  }
  async getSegments(sessionId: number): Promise<Segment[]> {
    await this.tick();
    return [...this.segments.values()]
      .filter((s) => s.sessionId === sessionId)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((s) => ({ ...s }));
  }
  async createSession(segs: Segment[], now: number): Promise<number> {
    await this.tick();
    const id = this.nextSessionId++;
    this.sessions.set(id, {
      id,
      status: 'ACTIVE',
      startedAt: now,
      endedAt: null,
      currentSegmentIndex: 0,
      accumulatedActiveMs: 0,
      lastResumedAt: now,
      plannedTotalMs: segs.reduce((sum, s) => sum + s.plannedMs, 0),
    });
    segs.forEach((s, index) => {
      const segId = this.nextSegmentId++;
      this.segments.set(segId, {
        ...s,
        id: segId,
        sessionId: id,
        orderIndex: index,
        actualMs: 0,
        status: index === 0 ? 'ACTIVE' : 'PENDING',
      });
    });
    return id;
  }
  async saveProgress(session: Session, changed: Segment[]): Promise<void> {
    await this.tick();
    if (this.failSaveProgress) throw new Error('save failed');
    this.sessions.set(session.id, { ...session });
    for (const s of changed) this.segments.set(s.id, { ...s });
  }
  async updateSegment(segment: Segment): Promise<void> {
    await this.tick();
    this.heartbeatWrites++;
    this.segments.set(segment.id, { ...segment });
  }
}

class FakeTasks {
  done = new Set<number>();
  async setCompleted(id: number, completed: boolean): Promise<void> {
    if (completed) this.done.add(id);
    else this.done.delete(id);
  }
  isDone = (id: number) => this.done.has(id);
}

// ---------------------------------------------------------------- harness

let fc: FakeClock;
let store: FakeStore;
let tasks: FakeTasks;
let settings: { autoAdvance: boolean };
let engine: SessionEngine;
let events: SessionEvent[];

const makeEngine = (): SessionEngine =>
  new SessionEngine({
    store,
    tasks,
    getSettings: async () => settings,
    clock: fc.clock,
    timers: fc,
  });

const wire = (e: SessionEngine) => {
  e.subscribeEvents((ev) => events.push(ev));
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) {
    await engine.idle();
    await new Promise<void>((r) => setImmediate(r));
  }
};
const advance = (ms: number) => fc.advance(ms, settle);

const taskSegment = (label: string, plannedMs: number, taskId: number | null = null): Segment =>
  newSegment({ sessionId: 0, orderIndex: 0, type: 'TASK', taskId, subjectId: taskId !== null ? 1 : null, label, plannedMs });

const breakSegment = (plannedMs: number): Segment =>
  newSegment({ sessionId: 0, orderIndex: 0, type: 'BREAK', label: 'Break', plannedMs });

const stored = (id: number): Session => store.sessions.get(id)!;
const storedSegments = (id: number): Segment[] =>
  [...store.segments.values()].filter((s) => s.sessionId === id).sort((a, b) => a.orderIndex - b.orderIndex);
const eventTypes = (): string[] => events.map((e) => e.type);

beforeEach(() => {
  fc = new FakeClock();
  store = new FakeStore();
  tasks = new FakeTasks();
  settings = { autoAdvance: true };
  events = [];
  engine = makeEngine();
  wire(engine);
});

// ---------------------------------------------------------------- SessionEngineTest (13)

describe('SessionEngine', () => {
  it('start_createsActiveSession', async () => {
    const id = await engine.start([taskSegment('A', 60_000, 1)]);
    const state = engine.getState();

    assert.ok(state.isRunning);
    assert.equal(state.sessionId, id);
    assert.equal(state.current?.label, 'A');
    assert.equal(stored(id).status, 'ACTIVE');
    assert.notEqual(stored(id).lastResumedAt, null);
    assert.equal(storedSegments(id)[0].status, 'ACTIVE');
  });

  it('pauseAndResume_freezeAndRestartTimer', async () => {
    const id = await engine.start([taskSegment('A', 60_000)]);
    await advance(300);

    await engine.pause();
    assert.ok(engine.getState().isPaused);
    const frozen = engine.getState().segmentElapsedMs;
    assert.ok(frozen >= 250, 'elapsed pause se pehle badhna chahiye');

    await advance(400);
    assert.equal(engine.getState().segmentElapsedMs, frozen, 'paused mein elapsed nahi badhna chahiye');
    assert.equal(stored(id).status, 'PAUSED');
    assert.equal(stored(id).lastResumedAt, null);
    assert.equal(stored(id).accumulatedActiveMs, frozen);

    await engine.resume();
    assert.ok(engine.getState().isRunning);
    await advance(600);
    assert.ok(engine.getState().segmentElapsedMs > frozen, 'resume ke baad elapsed badhna chahiye');
    assert.notEqual(stored(id).lastResumedAt, null);
  });

  it('timerAccuracy_matchesWallClock', async () => {
    await engine.start([taskSegment('A', 60_000)]);
    await advance(1_000);
    await engine.pause();

    assert.equal(engine.getState().segmentElapsedMs, 1_000);
  });

  it('complete_marksTaskDoneAndMovesOn', async () => {
    const id = await engine.start([taskSegment('A', 60_000, 11), breakSegment(60_000), taskSegment('B', 60_000, 12)]);

    await engine.completeCurrent();
    assert.equal(engine.getState().currentIndex, 1);

    const segs = storedSegments(id);
    assert.equal(segs[0].status, 'COMPLETED');
    assert.equal(segs[1].status, 'ACTIVE');
    assert.equal(segs[1].plannedMs, 60_000, 'break ka time nahi badalna chahiye');
    assert.ok(tasks.isDone(11), 'Done se task completed hona chahiye');
    assert.ok(!tasks.isDone(12));
  });

  it('skip_keepsTaskPendingAndDropsBreak', async () => {
    const id = await engine.start([taskSegment('A', 60_000, 11), breakSegment(60_000), taskSegment('B', 60_000, 12)]);

    // 1 min se kam chala, to adaptive rule agla break hata deta hai.
    await engine.skipCurrent();
    assert.equal(engine.getState().currentIndex, 2);

    const segs = storedSegments(id);
    assert.equal(segs[0].status, 'SKIPPED');
    assert.equal(segs[1].status, 'SKIPPED');
    assert.equal(segs[2].status, 'ACTIVE');
    assert.ok(!tasks.isDone(11), 'Skip se task pending hi rehna chahiye');
  });

  it('complete_lastSegmentFinishesSession', async () => {
    const id = await engine.start([taskSegment('A', 60_000, 11)]);

    await engine.completeCurrent();
    assert.equal(engine.getState().status, 'COMPLETED');

    assert.equal(stored(id).status, 'COMPLETED');
    assert.notEqual(stored(id).endedAt, null);
    assert.equal(stored(id).lastResumedAt, null);
    assert.equal(fc.pendingCount(), 0, 'session khatam: koi timer baaki nahi');
  });

  it('stop_abortsSessionAndSavesProgress', async () => {
    const id = await engine.start([taskSegment('A', 60_000), taskSegment('B', 60_000)]);
    await advance(300);

    await engine.stop();
    assert.equal(engine.getState().status, 'ABORTED');

    assert.equal(stored(id).status, 'ABORTED');
    assert.notEqual(stored(id).endedAt, null);
    const first = storedSegments(id)[0];
    assert.equal(first.status, 'SKIPPED');
    assert.ok(first.actualMs >= 250, 'jitna time laga wo save hona chahiye');
    assert.equal(fc.pendingCount(), 0);
  });

  it('newSession_abortsTheOldOne', async () => {
    const first = await engine.start([taskSegment('A', 60_000)]);
    const second = await engine.start([taskSegment('B', 60_000)]);

    assert.notEqual(first, second);
    assert.equal(stored(first).status, 'ABORTED');
    assert.equal((await store.getActive())!.id, second);
    assert.equal(engine.getState().sessionId, second);
  });

  it('autoAdvanceOn_movesOnAtPlannedTime', async () => {
    const id = await engine.start([taskSegment('A', 500, 11), taskSegment('B', 60_000)]);

    await advance(600);
    assert.equal(engine.getState().currentIndex, 1);

    const first = storedSegments(id)[0];
    assert.equal(first.status, 'COMPLETED');
    assert.ok(first.actualMs >= 400, `actual ~planned hona chahiye, mila ${first.actualMs}`);
    assert.ok(!tasks.isDone(11), 'timer se khatam hone par task done mark nahi hota');
    assert.ok(events.some((e) => e.type === 'SegmentFinished' && e.auto));
  });

  it('autoAdvanceOff_staysOnSegmentAndOverruns', async () => {
    settings.autoAdvance = false;
    await engine.start([taskSegment('A', 500), taskSegment('B', 60_000)]);

    await advance(1_500);
    assert.equal(events.filter((e) => e.type === 'PlannedTimeReached').length, 1);
    const s = engine.getState();
    assert.ok(s.isOverrun);
    assert.equal(s.currentIndex, 0, 'agle segment par nahi jaana chahiye');
    assert.ok(s.isRunning);
  });

  it('overrun_shortensNextBreak', async () => {
    settings.autoAdvance = false;
    const id = await engine.start([taskSegment('A', 300), breakSegment(120_000), taskSegment('B', 60_000)]);

    await advance(300);
    await advance(5_500); // overrun 5 s ki tolerance se zyada

    await engine.completeCurrent();
    assert.equal(engine.getState().currentIndex, 1);

    const breakPlanned = storedSegments(id)[1].plannedMs;
    assert.ok(breakPlanned < 120_000, `break chhota hona chahiye, mila ${breakPlanned}`);
    assert.ok(breakPlanned >= 60_000, 'break floor (1 min) se neeche nahi');
    assert.ok(events.some((e) => e.type === 'ScheduleAdjusted'));
  });

  it('processDeath_recoversPausedWithElapsedTime', async () => {
    // Pehla "process": session shuru, phir bina pause kiye achanak maut (timers band, DB wahi).
    const first = makeEngine();
    const id = await first.start([taskSegment('A', 60_000), taskSegment('B', 60_000)]);
    first.dispose();
    fc.now += 400; // app band rehne ka time

    // Naya "process": naya engine, recover().
    engine = makeEngine();
    wire(engine);
    await engine.recover();
    const restored = engine.getState();

    assert.ok(restored.isPaused, 'recovery ke baad PAUSED hona chahiye');
    assert.ok(restored.recovered);
    assert.equal(restored.sessionId, id);
    assert.equal(restored.currentIndex, 0);
    assert.ok(restored.segmentElapsedMs >= 350, `band rehne ka time judna chahiye, mila ${restored.segmentElapsedMs}`);

    assert.equal(stored(id).status, 'PAUSED');
    assert.equal(stored(id).lastResumedAt, null);
    assert.equal(storedSegments(id)[0].status, 'ACTIVE');

    // User Resume dabata hai.
    await engine.resume();
    const resumed = engine.getState();
    assert.ok(resumed.isRunning);
    assert.ok(!resumed.recovered);
  });

  it('rapidCommands_keepStateConsistent', async () => {
    const id = await engine.start([taskSegment('A', 60_000)]);

    // Kai commands bina intezaar ke ek saath: queue state ko ek-ek karke badalti hai.
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        const a = engine.pause();
        const b = engine.resume();
        await Promise.all([a, b]);
      }),
    );
    await advance(1_500);

    const inMemory = engine.getState();
    const row = stored(id);
    assert.equal(inMemory.status, row.status, 'memory aur DB ka status same hona chahiye');
    assert.ok(inMemory.segmentElapsedMs >= 0 && inMemory.segmentElapsedMs <= 10_000);
    if (row.status === 'ACTIVE') assert.notEqual(row.lastResumedAt, null);
    else assert.equal(row.lastResumedAt, null);
    assert.equal(events.filter((e) => e.type === 'Error').length, 0);
  });
});

// ---------------------------------------------------------------- RecoveryFlagTest (3)

describe('recoveryFinished flag', () => {
  it('flagStartsFalse', () => {
    assert.equal(makeEngine().getRecoveryFinished(), false);
  });

  it('recoverWithNothingStored_setsFlagAndStaysIdle', async () => {
    await engine.recover();
    assert.equal(engine.getRecoveryFinished(), true);
    assert.ok(engine.getState().isIdle);
  });

  it('recoverWithStoredSession_setsFlagAndRestoresPaused', async () => {
    const dead = makeEngine();
    await dead.start([taskSegment('A', 60_000)]);
    dead.dispose();

    const revived = makeEngine();
    await revived.recover();
    assert.equal(revived.getRecoveryFinished(), true);
    assert.ok(revived.getState().isPaused);
    assert.ok(revived.getState().recovered);
    revived.dispose();
  });
});

// ---------------------------------------------------------------- extra tests (engine ke baaki niyam)

describe('SessionEngine: extra rules', () => {
  it('start with no segments is rejected', async () => {
    await assert.rejects(() => engine.start([]), /at least one segment/);
  });

  it('pause/resume on idle engine do nothing', async () => {
    await engine.pause();
    await engine.resume();
    assert.ok(engine.getState().isIdle);
    assert.deepEqual(events, []);
  });

  it('start emits SegmentStarted(0, label)', async () => {
    await engine.start([taskSegment('Maths', 60_000)]);
    assert.deepEqual(events, [{ type: 'SegmentStarted', index: 0, label: 'Maths' }]);
  });

  it('paused session stays paused after skip (next segment not resumed)', async () => {
    const id = await engine.start([taskSegment('A', 60_000), taskSegment('B', 60_000)]);
    await engine.pause();
    await engine.skipCurrent();

    assert.equal(engine.getState().currentIndex, 1);
    assert.ok(engine.getState().isPaused);
    assert.equal(stored(id).lastResumedAt, null);
    assert.equal(stored(id).accumulatedActiveMs, 0);
  });

  it('adjustment sends ONE ScheduleAdjusted event with "Now: <label>", not SegmentStarted', async () => {
    await engine.start([taskSegment('A', 60_000, 1), breakSegment(60_000), taskSegment('B', 60_000, 2)]);
    events = [];
    await engine.skipCurrent(); // quick skip: break hata, B shuru

    assert.deepEqual(eventTypes(), ['SegmentSkipped', 'ScheduleAdjusted']);
    const adjusted = events[1] as Extract<SessionEvent, { type: 'ScheduleAdjusted' }>;
    assert.equal(adjusted.message, 'Task skipped early, so the next break was removed. Now: B');
  });

  it('without adjustment the next segment sends SegmentStarted', async () => {
    await engine.start([taskSegment('A', 60_000, 1), breakSegment(60_000)]);
    events = [];
    await advance(60_000); // poora time chala, auto advance
    assert.deepEqual(events, [
      { type: 'SegmentFinished', index: 0, auto: true },
      { type: 'SegmentStarted', index: 1, label: 'Break' },
    ]);
  });

  it('finishing the last segment emits SessionFinished and dismissFinished makes engine idle', async () => {
    const id = await engine.start([taskSegment('A', 60_000, 1)]);
    await engine.completeCurrent();
    assert.ok(events.some((e) => e.type === 'SessionFinished' && e.sessionId === id));

    await engine.dismissFinished();
    assert.ok(engine.getState().isIdle);
  });

  it('dismissFinished does not touch a live session', async () => {
    await engine.start([taskSegment('A', 60_000)]);
    await engine.dismissFinished();
    assert.ok(engine.getState().isRunning);
  });

  it('derived state: remainingSessionMs, upcoming, counts, overrun clamp', async () => {
    settings.autoAdvance = false;
    await engine.start([taskSegment('A', 1_000), breakSegment(5_000), taskSegment('B', 10_000)]);

    let s = engine.getState();
    assert.equal(s.remainingSessionMs, 1_000 + 5_000 + 10_000);
    assert.equal(s.upcoming.length, 2);

    await advance(4_000); // overrun: current ka bacha hua 0 maana jaata hai
    s = engine.getState();
    assert.ok(s.isOverrun);
    assert.equal(s.remainingSessionMs, 15_000);
    assert.equal(s.progress, 1);

    await engine.completeCurrent();
    s = engine.getState();
    assert.equal(s.completedCount, 1);
    assert.equal(s.skippedCount, 0);
  });

  it('stale transition is ignored: pause before planned time means no auto advance', async () => {
    await engine.start([taskSegment('A', 1_000), taskSegment('B', 60_000)]);
    await advance(600);
    await engine.pause();
    await advance(5_000);
    assert.equal(engine.getState().currentIndex, 0);

    await engine.resume();
    await advance(500); // baaki 400 ms poore
    assert.equal(engine.getState().currentIndex, 1);
  });

  it('transition timer restarts after resume with remaining time only', async () => {
    const id = await engine.start([taskSegment('A', 1_000), taskSegment('B', 60_000)]);
    await advance(900);
    await engine.pause();
    await advance(60_000);
    await engine.resume();
    await advance(50);
    assert.equal(engine.getState().currentIndex, 0);
    await advance(100);
    assert.equal(engine.getState().currentIndex, 1);
    assert.equal(storedSegments(id)[0].actualMs, 1_000);
  });

  it('heartbeat writes actualMs to DB every 10 s', async () => {
    const id = await engine.start([taskSegment('A', 120_000)]);
    await advance(10_000);
    assert.equal(store.heartbeatWrites, 1);
    assert.equal(storedSegments(id)[0].actualMs, 10_000);
    await advance(10_000);
    assert.equal(store.heartbeatWrites, 2);
  });

  it('recover: ACTIVE session killed long ago is capped at the planned time', async () => {
    const dead = makeEngine();
    const id = await dead.start([taskSegment('A', 60_000), taskSegment('B', 60_000)]);
    dead.dispose();
    fc.now += 10 * 60_000; // 10 min band

    engine = makeEngine();
    await engine.recover();
    assert.equal(engine.getState().segmentElapsedMs, 60_000);
    assert.equal(storedSegments(id)[0].actualMs, 60_000);
    assert.ok(engine.getState().isPaused);
  });

  it('recover: PAUSED session keeps its accumulated time exactly', async () => {
    const dead = makeEngine();
    const id = await dead.start([taskSegment('A', 60_000)]);
    await fc.advance(2_000, settle);
    await dead.pause();
    dead.dispose();
    fc.now += 30 * 60_000;

    engine = makeEngine();
    await engine.recover();
    assert.equal(engine.getState().segmentElapsedMs, 2_000);
    assert.equal(stored(id).accumulatedActiveMs, 2_000);
  });

  it('recover: session without segments is aborted as orphan', async () => {
    store.sessions.set(7, {
      id: 7,
      status: 'ACTIVE',
      startedAt: 1,
      endedAt: null,
      currentSegmentIndex: 0,
      accumulatedActiveMs: 0,
      lastResumedAt: 1,
      plannedTotalMs: 0,
    });
    await engine.recover();
    assert.equal(stored(7).status, 'ABORTED');
    assert.ok(engine.getState().isIdle);
    assert.ok(engine.getRecoveryFinished());
  });

  it('recover: flag is set even if the store fails, and an Error event is emitted', async () => {
    store.failGetActive = true;
    await engine.recover();
    assert.equal(engine.getRecoveryFinished(), true);
    assert.ok(events.some((e) => e.type === 'Error'));
  });

  it('awaitRecovery resolves true when recovery finishes and false on timeout', async () => {
    const waiting = engine.awaitRecovery(3_000);
    await engine.recover();
    assert.equal(await waiting, true);

    const other = makeEngine();
    const timedOut = other.awaitRecovery(3_000);
    fc.now += 3_000;
    await fc.advance(0, async () => {});
    // fake timers: 3000 ms guzar gaye
    await fc.advance(3_000, async () => {});
    assert.equal(await timedOut, false);
  });

  it('start aborts orphan ACTIVE rows left in the DB', async () => {
    const dead = makeEngine();
    const oldId = await dead.start([taskSegment('A', 60_000)]);
    dead.dispose();

    const newId = await engine.start([taskSegment('B', 60_000)]);
    assert.equal(stored(oldId).status, 'ABORTED');
    assert.equal(storedSegments(oldId)[0].status, 'SKIPPED');
    assert.equal(storedSegments(oldId)[0].actualMs, 0);
    assert.equal(stored(newId).status, 'ACTIVE');
  });

  it('errors inside commands become Error events and do not break the queue', async () => {
    await engine.start([taskSegment('A', 60_000), taskSegment('B', 60_000)]);
    store.failSaveProgress = true;
    await engine.pause();
    assert.ok(events.some((e) => e.type === 'Error' && e.message === 'save failed'));

    store.failSaveProgress = false;
    await engine.pause();
    assert.ok(engine.getState().isPaused);
  });

  it('state snapshot is stable (same object) when nothing changed', async () => {
    await engine.start([taskSegment('A', 60_000)]);
    const a = engine.getState();
    const b = engine.getState();
    assert.equal(a, b);

    await engine.pause();
    const p1 = engine.getState();
    await advance(1_000); // paused: ticker kuch nahi badalta
    assert.equal(engine.getState(), p1);
  });

  it('acknowledgeRecovery clears the recovered flag', async () => {
    const dead = makeEngine();
    await dead.start([taskSegment('A', 60_000)]);
    dead.dispose();

    engine = makeEngine();
    await engine.recover();
    assert.ok(engine.getState().recovered);
    await engine.acknowledgeRecovery();
    assert.ok(!engine.getState().recovered);
    assert.ok(engine.getState().isPaused);
  });
});
