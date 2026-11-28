// Home + Settings ke pure helpers ke tests:
//   npx tsx --test src/viewmodels/home-settings-logic.test.ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { newSegment } from '../domain/models';
import { createEngineState, IDLE_ENGINE_STATE } from '../engine/engine-models';
import {
  clampInt,
  formatHeaderDate,
  greeting,
  liveInfoFrom,
  MAX_BREAK,
  MAX_GOAL,
  MIN_BREAK,
  MIN_GOAL,
  sameLiveInfo,
  startOfToday,
  todayProgress,
} from './home-logic';

const MIN = 60_000;

describe('greeting', () => {
  test('hour ke hisaab se', () => {
    assert.equal(greeting(0), 'Good morning');
    assert.equal(greeting(11), 'Good morning');
    assert.equal(greeting(12), 'Good afternoon');
    assert.equal(greeting(16), 'Good afternoon');
    assert.equal(greeting(17), 'Good evening');
    assert.equal(greeting(23), 'Good evening');
  });
});

describe('dates', () => {
  test('formatHeaderDate: EEEE, d MMM', () => {
    assert.equal(formatHeaderDate(new Date(2026, 10, 27, 15, 5)), 'Friday, 27 Nov');
    assert.equal(formatHeaderDate(new Date(2026, 0, 4, 9, 0)), 'Sunday, 4 Jan');
  });

  test('startOfToday: aaj ke 00:00:00.000', () => {
    const now = new Date(2026, 10, 27, 15, 5, 42, 123).getTime();
    assert.equal(startOfToday(now), new Date(2026, 10, 27, 0, 0, 0, 0).getTime());
    // raat 12 ke theek baad bhi wahi din
    const justAfterMidnight = new Date(2026, 10, 28, 0, 0, 1).getTime();
    assert.equal(startOfToday(justAfterMidnight), new Date(2026, 10, 28, 0, 0, 0, 0).getTime());
  });
});

describe('todayProgress', () => {
  test('goal ke hisaab se, goal 0 ho to 0', () => {
    assert.equal(todayProgress(30 * MIN, 120), 0.25);
    assert.equal(todayProgress(240 * MIN, 120), 2);
    assert.equal(todayProgress(10 * MIN, 0), 0);
  });
});

describe('live session info', () => {
  const segments = [
    newSegment({ sessionId: 1, orderIndex: 0, type: 'TASK', label: 'Maths', plannedMs: 25 * MIN, status: 'ACTIVE' }),
    newSegment({ sessionId: 1, orderIndex: 1, type: 'BREAK', label: 'Break', plannedMs: 5 * MIN }),
  ];
  const state = (status: 'ACTIVE' | 'PAUSED' | 'COMPLETED', elapsed = 0) =>
    createEngineState({ sessionId: 1, status, segments, currentIndex: 0, segmentElapsedMs: elapsed, recovered: false });

  test('running / paused par info, idle ya finished par null', () => {
    assert.deepEqual(liveInfoFrom(state('ACTIVE')), {
      label: 'Maths',
      isPaused: false,
      segmentNumber: 1,
      segmentCount: 2,
    });
    assert.equal(liveInfoFrom(state('PAUSED'))?.isPaused, true);
    assert.equal(liveInfoFrom(state('COMPLETED')), null);
    assert.equal(liveInfoFrom(IDLE_ENGINE_STATE), null);
  });

  test('timer tick (elapsed badalna) se info "badla hua" nahi maana jaata', () => {
    const a = liveInfoFrom(state('ACTIVE', 1000));
    const b = liveInfoFrom(state('ACTIVE', 1250));
    assert.equal(sameLiveInfo(a, b), true);
    assert.equal(sameLiveInfo(a, liveInfoFrom(state('PAUSED', 1250))), false);
    assert.equal(sameLiveInfo(null, null), true);
    assert.equal(sameLiveInfo(a, null), false);
  });
});

describe('settings limits', () => {
  test('clampInt aur limits (Kotlin SettingsViewModel)', () => {
    assert.equal(clampInt(0, MIN_BREAK, MAX_BREAK), 1);
    assert.equal(clampInt(99, MIN_BREAK, MAX_BREAK), 60);
    assert.equal(clampInt(10, MIN_GOAL, MAX_GOAL), 15);
    assert.equal(clampInt(1000, MIN_GOAL, MAX_GOAL), 600);
    assert.equal(clampInt(120, MIN_GOAL, MAX_GOAL), 120);
  });
});
