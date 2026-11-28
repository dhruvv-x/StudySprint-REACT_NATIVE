// History + Analytics ke pure logic ke tests:
//   npx tsx --test src/viewmodels/history-analytics-logic.test.ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { AnalyticsRow, SessionBrief, Subject } from '../domain/models';
import {
  computeAnalytics,
  dailyBars,
  formatAnalyticsDuration,
  pace,
  subjectShares,
  windowStart,
} from './analytics-logic';
import { dayStartOf, formatGroupDate, groupByDay } from './history-logic';

const MIN = 60_000;
// Local time mein tareekh (month 0-based). Tests timezone se bachne ke liye sab local hai.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).getTime();

const brief = (id: number, startedAt: number): SessionBrief => ({
  id,
  status: 'COMPLETED',
  startedAt,
  plannedTotalMs: 30 * MIN,
  focusedMs: 25 * MIN,
});

const row = (
  sessionId: number,
  startedAt: number,
  subjectId: number | null,
  plannedMs: number,
  actualMs: number,
  status: AnalyticsRow['status'] = 'COMPLETED',
): AnalyticsRow => ({ sessionId, startedAt, subjectId, plannedMs, actualMs, status });

const subject = (id: number, name: string, colorIndex: number): Subject => ({ id, name, colorIndex, createdAt: id });

describe('History groupByDay', () => {
  const now = at(2026, 10, 27, 15); // Fri, 27 Nov 2026

  test('Today / Yesterday / tareekh, naye pehle', () => {
    const list = [
      brief(5, at(2026, 10, 27, 14)),
      brief(4, at(2026, 10, 27, 9)),
      brief(3, at(2026, 10, 26, 20)),
      brief(2, at(2026, 10, 20, 10)),
      brief(1, at(2026, 10, 20, 8)),
    ];
    const groups = groupByDay(list, now);
    assert.deepEqual(groups.map((g) => g.label), ['Today', 'Yesterday', 'Fri, 20 Nov']);
    assert.deepEqual(groups.map((g) => g.sessions.map((s) => s.id)), [[5, 4], [3], [2, 1]]);
  });

  test('khali list = koi group nahi', () => {
    assert.deepEqual(groupByDay([], now), []);
  });

  test('raat 11:59 aur 12:00 alag din', () => {
    const groups = groupByDay([brief(2, at(2026, 10, 27, 0, 0)), brief(1, at(2026, 10, 26, 23, 59))], now);
    assert.deepEqual(groups.map((g) => g.label), ['Today', 'Yesterday']);
  });

  test('formatGroupDate: EEE, d MMM', () => {
    assert.equal(formatGroupDate(dayStartOf(at(2026, 10, 3))), 'Tue, 3 Nov');
  });
});

describe('Analytics windowStart / dailyBars', () => {
  const now = at(2026, 10, 27, 15); // Fri

  test('windowStart: aaj milakar 7 din', () => {
    assert.equal(windowStart(7, now), dayStartOf(at(2026, 10, 21)));
    assert.equal(windowStart(1, now), dayStartOf(now));
  });

  test('7 din: weekday ke pehle akshar, aaj aakhri bar', () => {
    const bars = dailyBars([], 7, now);
    assert.equal(bars.length, 7);
    // window: Sat 21 Nov .. Fri 27 Nov
    assert.deepEqual(bars.map((b) => b.label), ['S', 'S', 'M', 'T', 'W', 'T', 'F']);
    assert.equal(bars[6].dayStart, dayStartOf(now));
  });

  test('30 din: har 5vi bar par din ki tareekh, baaki khali', () => {
    const bars = dailyBars([], 30, now);
    assert.equal(bars.length, 30);
    // window 29 Oct se shuru: index 0 -> "29", index 5 -> "3" (Nov)
    assert.equal(bars[0].label, '29');
    assert.equal(bars[1].label, '');
    assert.equal(bars[5].label, '3');
    assert.equal(bars[25].label, '23');
    assert.equal(bars[29].label, '');
  });

  test('focused time usi din ki bar mein jud-ta hai (session shuru hone ka din)', () => {
    const rows = [
      row(1, at(2026, 10, 27, 9), 1, 25 * MIN, 20 * MIN),
      row(1, at(2026, 10, 27, 9), 2, 25 * MIN, 5 * MIN),
      row(2, at(2026, 10, 25, 22), 1, 25 * MIN, 10 * MIN),
    ];
    const bars = dailyBars(rows, 7, now);
    assert.equal(bars[6].focusedMs, 25 * MIN);
    assert.equal(bars[4].focusedMs, 10 * MIN);
    assert.equal(bars[5].focusedMs, 0);
  });
});

describe('Analytics subjectShares / pace', () => {
  const subjects = [subject(1, 'Maths', 0), subject(2, 'Physics', 3)];

  test('zyada se kam, fraction sabse bade ke hisaab se', () => {
    const rows = [
      row(1, 1, 1, 25 * MIN, 20 * MIN),
      row(2, 1, 2, 25 * MIN, 40 * MIN),
      row(3, 1, 1, 25 * MIN, 20 * MIN),
    ];
    const shares = subjectShares(rows, subjects);
    assert.deepEqual(shares.map((s) => s.name), ['Maths', 'Physics']);
    // 40 vs 40: stable order (pehle aaya = Maths)
    assert.equal(shares[0].fraction, 1);
    assert.equal(shares[1].fraction, 1);
  });

  test('delete hua subject = "Deleted subject", colorIndex -1; subjectId null aur 0 actual ignore', () => {
    const rows = [row(1, 1, 99, 25 * MIN, 30 * MIN), row(1, 1, null, 25 * MIN, 50 * MIN), row(1, 1, 1, 25 * MIN, 0)];
    const shares = subjectShares(rows, subjects);
    assert.equal(shares.length, 1);
    assert.equal(shares[0].name, 'Deleted subject');
    assert.equal(shares[0].colorIndex, -1);
  });

  test('koi data nahi = khali', () => {
    assert.deepEqual(subjectShares([], subjects), []);
  });

  test('pace: planned vs actual sirf COMPLETED par, skipped alag ginti', () => {
    const rows = [
      row(1, 1, 1, 25 * MIN, 30 * MIN, 'COMPLETED'),
      row(1, 1, 1, 25 * MIN, 10 * MIN, 'SKIPPED'),
      row(2, 1, 2, 20 * MIN, 15 * MIN, 'COMPLETED'),
      row(2, 1, 2, 20 * MIN, 0, 'SKIPPED'),
    ];
    assert.deepEqual(pace(rows), { plannedMs: 45 * MIN, actualMs: 45 * MIN, completedTasks: 2, skippedTasks: 2 });
  });
});

describe('computeAnalytics', () => {
  const now = at(2026, 10, 27, 15);

  test('total, daily average (integer division), distinct sessions', () => {
    const rows = [
      row(1, at(2026, 10, 27, 9), 1, 25 * MIN, 25 * MIN),
      row(1, at(2026, 10, 27, 9), 1, 25 * MIN, 25 * MIN),
      row(2, at(2026, 10, 26, 9), 1, 25 * MIN, 10 * MIN),
    ];
    const state = computeAnalytics(rows, [subject(1, 'Maths', 0)], 7, now);
    assert.equal(state.hasData, true);
    assert.equal(state.totalFocusedMs, 60 * MIN);
    assert.equal(state.dailyAverageMs, Math.floor((60 * MIN) / 7));
    assert.equal(state.sessionCount, 2);
    assert.equal(state.rangeDays, 7);
    assert.equal(state.isLoading, false);
    assert.equal(state.isError, false);
  });

  test('rows nahi = hasData false', () => {
    const state = computeAnalytics([], [], 30, now);
    assert.equal(state.hasData, false);
    assert.equal(state.bars.length, 30);
  });
});

describe('formatAnalyticsDuration', () => {
  test('minutes aur hours', () => {
    assert.equal(formatAnalyticsDuration(0), '0 min');
    assert.equal(formatAnalyticsDuration(45 * MIN), '45 min');
    assert.equal(formatAnalyticsDuration(60 * MIN), '1 h 0 min');
    assert.equal(formatAnalyticsDuration(135 * MIN + 59_000), '2 h 15 min');
  });
});
