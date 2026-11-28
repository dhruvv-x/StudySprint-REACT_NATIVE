// Active Session + Summary ke pure helpers ke tests. Chalane ke liye:
//   npx tsx --test src/viewmodels/session-screens-logic.test.ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { newSegment, type Segment } from '../domain/models';
import { createEngineState, IDLE_ENGINE_STATE, type EngineState } from '../engine/engine-models';
import {
  eventMessage,
  formatClock12,
  formatDuration,
  formatStart,
  plural,
  sessionLeftText,
  timerDescription,
  wholeMinutes,
} from './session-text';
import { OVERRUN_TOLERANCE_MS, segmentChip, summarize } from './summary-logic';

const MIN = 60_000;

function seg(partial: Partial<Segment> & { orderIndex: number }): Segment {
  return newSegment({ sessionId: 1, type: 'TASK', label: `S${partial.orderIndex}`, plannedMs: 25 * MIN, ...partial });
}

function liveState(opts: {
  status?: 'ACTIVE' | 'PAUSED';
  elapsed: number;
  index?: number;
  segments?: Segment[];
}): EngineState {
  const segments = opts.segments ?? [
    seg({ orderIndex: 0, plannedMs: 25 * MIN, status: 'ACTIVE' }),
    seg({ orderIndex: 1, type: 'BREAK', plannedMs: 5 * MIN }),
    seg({ orderIndex: 2, plannedMs: 30 * MIN }),
  ];
  return createEngineState({
    sessionId: 1,
    status: opts.status ?? 'ACTIVE',
    segments,
    currentIndex: opts.index ?? 0,
    segmentElapsedMs: opts.elapsed,
    recovered: false,
  });
}

describe('clock/date formatting', () => {
  test('formatClock12 (12 ghante, AM/PM)', () => {
    assert.equal(formatClock12(new Date(2026, 10, 27, 15, 5).getTime()), '3:05 PM');
    assert.equal(formatClock12(new Date(2026, 10, 27, 0, 0).getTime()), '12:00 AM');
    assert.equal(formatClock12(new Date(2026, 10, 27, 12, 30).getTime()), '12:30 PM');
    assert.equal(formatClock12(new Date(2026, 10, 27, 9, 7).getTime()), '9:07 AM');
  });

  test('formatStart: d MMM, h:mm a', () => {
    assert.equal(formatStart(new Date(2026, 10, 27, 15, 5).getTime()), '27 Nov, 3:05 PM');
    assert.equal(formatStart(new Date(2026, 0, 3, 8, 45).getTime()), '3 Jan, 8:45 AM');
  });

  test('formatDuration / wholeMinutes / plural', () => {
    assert.equal(formatDuration(0), '0 min 0 s');
    assert.equal(formatDuration(125_000), '2 min 5 s');
    assert.equal(formatDuration(59_999), '0 min 59 s');
    assert.equal(wholeMinutes(25 * MIN + 59_000), 25);
    assert.equal(plural(1, 'minute'), '1 minute');
    assert.equal(plural(0, 'second'), '0 seconds');
    assert.equal(plural(2, 'minute'), '2 minutes');
  });
});

describe('sessionLeftText / timerDescription', () => {
  const now = new Date(2026, 10, 27, 15, 0).getTime();

  test('running: "About N min left in session, ends ~time"', () => {
    // current 25 min, 5 min ho gaye -> bacha 20 + break 5 + task 30 = 55 min
    const state = liveState({ elapsed: 5 * MIN });
    assert.equal(sessionLeftText(state, now), 'About 55 min left in session, ends ~3:55 PM');
  });

  test('paused: end time nahi dikhta', () => {
    const state = liveState({ status: 'PAUSED', elapsed: 5 * MIN });
    assert.equal(sessionLeftText(state, now), 'About 55 min left in session');
  });

  test('minutes upar ki taraf round hote hain', () => {
    const state = liveState({ status: 'PAUSED', elapsed: 25 * MIN - 1000 }); // 1 sec bacha
    // 1s + 5m + 30m = 35m 1s -> 36
    assert.equal(sessionLeftText(state, now), 'About 36 min left in session');
  });

  test('overrun mein current ka bacha time 0 ginte hain', () => {
    const state = liveState({ status: 'PAUSED', elapsed: 30 * MIN });
    assert.equal(sessionLeftText(state, now), 'About 35 min left in session');
  });

  test('timerDescription: remaining', () => {
    const state = liveState({ status: 'PAUSED', elapsed: 25 * MIN - (12 * MIN + 30_000) });
    assert.equal(
      timerDescription(state, now),
      '12 minutes 30 seconds remaining. 25 minutes planned. About 48 min left in session',
    );
  });

  test('timerDescription: overrun', () => {
    const state = liveState({ status: 'PAUSED', elapsed: 26 * MIN + 1000 });
    assert.equal(
      timerDescription(state, now),
      '1 minute 1 second over the planned time. 25 minutes planned. About 35 min left in session',
    );
  });

  test('timerDescription: current nahi ho to khaali', () => {
    assert.equal(timerDescription(IDLE_ENGINE_STATE, now), '');
  });
});

describe('eventMessage', () => {
  test('Kotlin wale messages', () => {
    assert.equal(eventMessage({ type: 'SegmentStarted', index: 0, label: 'Maths' }), 'Now: Maths');
    assert.equal(eventMessage({ type: 'SegmentSkipped', index: 1 }), 'Segment skipped');
    assert.equal(eventMessage({ type: 'ScheduleAdjusted', message: 'Break shortened. Now: Physics' }), 'Break shortened. Now: Physics');
    assert.equal(
      eventMessage({ type: 'PlannedTimeReached', index: 0 }),
      'Planned time reached. Tap Done, or keep going to run over.',
    );
    assert.equal(eventMessage({ type: 'Error', message: 'boom' }), 'Error: boom');
  });

  test('baaki events par snackbar nahi', () => {
    assert.equal(eventMessage({ type: 'Paused' }), null);
    assert.equal(eventMessage({ type: 'Resumed' }), null);
    assert.equal(eventMessage({ type: 'SegmentFinished', index: 0, auto: false }), null);
    assert.equal(eventMessage({ type: 'SessionFinished', sessionId: 1 }), null);
    assert.equal(eventMessage({ type: 'SessionAborted', sessionId: 1 }), null);
  });
});

describe('summary', () => {
  const segments: Segment[] = [
    seg({ orderIndex: 0, plannedMs: 25 * MIN, actualMs: 25 * MIN, status: 'COMPLETED' }),
    seg({ orderIndex: 1, type: 'BREAK', plannedMs: 5 * MIN, actualMs: 4 * MIN, status: 'COMPLETED' }),
    seg({ orderIndex: 2, plannedMs: 30 * MIN, actualMs: 10 * MIN, status: 'SKIPPED' }),
    seg({ orderIndex: 3, type: 'BREAK', plannedMs: 5 * MIN, actualMs: 0, status: 'PENDING' }),
    seg({ orderIndex: 4, plannedMs: 20 * MIN, actualMs: 0, status: 'PENDING' }),
  ];

  test('summarize: focused sirf TASK ka, planned/actual sab ka', () => {
    const s = summarize(segments);
    assert.equal(s.focusedMs, 35 * MIN);
    assert.equal(s.plannedMs, 85 * MIN);
    assert.equal(s.actualMs, 39 * MIN);
    assert.equal(s.taskCount, 3);
    assert.equal(s.finishedTasks, 1);
    assert.equal(s.skippedTasks, 1);
  });

  test('summarize: khaali list', () => {
    assert.deepEqual(summarize([]), {
      focusedMs: 0,
      plannedMs: 0,
      actualMs: 0,
      taskCount: 0,
      finishedTasks: 0,
      skippedTasks: 0,
    });
  });

  test('segmentChip: Success / Overrun (5 sec tolerance) / Skipped / Not started', () => {
    const base = seg({ orderIndex: 0, plannedMs: 10 * MIN, status: 'COMPLETED' });
    assert.deepEqual(segmentChip({ ...base, actualMs: 10 * MIN }), { label: 'Success', kind: 'Success' });
    assert.deepEqual(segmentChip({ ...base, actualMs: 10 * MIN + OVERRUN_TOLERANCE_MS }), {
      label: 'Success',
      kind: 'Success',
    });
    assert.deepEqual(segmentChip({ ...base, actualMs: 10 * MIN + OVERRUN_TOLERANCE_MS + 1 }), {
      label: 'Overrun',
      kind: 'Overrun',
    });
    assert.deepEqual(segmentChip({ ...base, status: 'SKIPPED' }), { label: 'Skipped', kind: 'Skipped' });
    assert.deepEqual(segmentChip({ ...base, status: 'PENDING' }), { label: 'Not started', kind: 'Neutral' });
    assert.deepEqual(segmentChip({ ...base, status: 'ACTIVE' }), { label: 'Not started', kind: 'Neutral' });
  });
});
