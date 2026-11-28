// Kotlin ke TimerMathTest, AdaptiveRulesTest, TimeSuggestionRulesTest ka port.
// Chalane ke liye:  npx tsx --test src/domain/domain.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AdaptiveRules } from './adaptive-rules';
import { newSegment, type Segment, type SegmentStatus } from './models';
import { SessionPlanner } from './session-planner';
import { TimeSuggestionRules } from './time-suggestion-rules';
import { TimerMath } from './timer-math';

describe('TimerMath', () => {
  it('elapsed while running adds time since resume', () => {
    assert.equal(TimerMath.elapsedMs(120_000, 1_000, 31_000), 150_000);
  });
  it('elapsed while paused does not grow', () => {
    assert.equal(TimerMath.elapsedMs(120_000, null, 999_999), 120_000);
  });
  it('elapsed after process death counts real time passed', () => {
    const killedAt = 5_000;
    assert.equal(TimerMath.elapsedMs(0, killedAt, killedAt + 10 * 60_000), 600_000);
  });
  it('elapsed never goes negative if clock went backwards', () => {
    assert.equal(TimerMath.elapsedMs(60_000, 50_000, 10_000), 60_000);
  });
  it('remaining and overrun', () => {
    assert.equal(TimerMath.remainingMs(60_000, 30_000), 30_000);
    assert.equal(TimerMath.remainingMs(60_000, 60_000), 0);
    assert.equal(TimerMath.remainingMs(60_000, 75_000), -15_000);
  });
  it('progress is clamped between 0 and 1', () => {
    assert.ok(Math.abs(TimerMath.progress(60_000, 30_000) - 0.5) < 0.0001);
    assert.equal(TimerMath.progress(60_000, 90_000), 1);
    assert.equal(TimerMath.progress(0, 5_000), 0);
  });
  it('formatClock countdown', () => {
    assert.equal(TimerMath.formatClock(25 * 60_000), '25:00');
    assert.equal(TimerMath.formatClock(90_000), '01:30');
    assert.equal(TimerMath.formatClock(59_999), '01:00');
    assert.equal(TimerMath.formatClock(0), '00:00');
    assert.equal(TimerMath.formatClock(3_661_000), '1:01:01');
  });
  it('formatClock overrun has plus sign', () => {
    assert.equal(TimerMath.formatClock(-5_000), '+00:05');
    assert.equal(TimerMath.formatClock(-135_000), '+02:15');
  });
});

const task = (plannedMin: number, actualMs: number): Segment =>
  newSegment({ sessionId: 1, orderIndex: 0, type: 'TASK', label: 'Task', plannedMs: plannedMin * 60_000, actualMs });
const brk = (plannedMin: number): Segment =>
  newSegment({ sessionId: 1, orderIndex: 1, type: 'BREAK', label: 'Break', plannedMs: plannedMin * 60_000 });
const done: SegmentStatus = 'COMPLETED';

describe('AdaptiveRules', () => {
  it('overrun shortens next break by half the overrun', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 14 * 60_000), done, brk(10));
    assert.equal(r.newBreakPlannedMs, 8 * 60_000);
    assert.notEqual(r.message, null);
    assert.equal(r.dropNextBreak, false);
  });
  it('overrun: break never below half of planned', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 40 * 60_000), done, brk(10));
    assert.equal(r.newBreakPlannedMs, 5 * 60_000);
  });
  it('overrun: short break stays at one minute floor', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 20 * 60_000), done, brk(1));
    assert.equal(r.newBreakPlannedMs, null);
    assert.equal(r.message, null);
  });
  it('overrun within tolerance does nothing', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 10 * 60_000 + 3_000), done, brk(5));
    assert.equal(r.newBreakPlannedMs, null);
  });
  it('overrun without next break does nothing', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 15 * 60_000), done, null);
    assert.equal(r.newBreakPlannedMs, null);
    assert.equal(r.message, null);
  });
  it('quick skip drops next break', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 20_000), 'SKIPPED', brk(5));
    assert.equal(r.dropNextBreak, true);
  });
  it('skip after real focus keeps break', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 3 * 60_000), 'SKIPPED', brk(5));
    assert.equal(r.dropNextBreak, false);
  });
  it('early finish gives notice only', () => {
    const r = AdaptiveRules.adjustAfter(task(10, 7 * 60_000), done, brk(5));
    assert.equal(r.newBreakPlannedMs, null);
    assert.equal(r.dropNextBreak, false);
    assert.ok(r.message !== null && r.message.includes('3 min'));
  });
  it('break segments are never adjusted', () => {
    const r = AdaptiveRules.adjustAfter({ ...brk(5), actualMs: 20 * 60_000 }, done, task(10, 0));
    assert.equal(r.message, null);
  });
});

describe('TimeSuggestionRules', () => {
  const avg = (runs: number, avgMs: number) => ({ taskId: 1, runs, avgActualMs: avgMs });
  it('no history gives no suggestion', () => {
    assert.equal(TimeSuggestionRules.suggest(null), null);
  });
  it('single run gives no suggestion', () => {
    assert.equal(TimeSuggestionRules.suggest(avg(1, 25 * 60_000)), null);
  });
  it('two runs uses average minutes', () => {
    assert.deepEqual(TimeSuggestionRules.suggest(avg(2, 25 * 60_000)), { minutes: 25, runs: 2 });
  });
  it('average rounds to nearest minute', () => {
    assert.equal(TimeSuggestionRules.suggest(avg(3, 1_536_000))?.minutes, 26);
    assert.equal(TimeSuggestionRules.suggest(avg(3, 1_524_000))?.minutes, 25);
  });
  it('tiny average is raised to one minute', () => {
    assert.equal(TimeSuggestionRules.suggest(avg(2, 10_000))?.minutes, 1);
  });
  it('huge average is capped at max', () => {
    assert.equal(TimeSuggestionRules.suggest(avg(2, 900 * 60_000))?.minutes, TimeSuggestionRules.MAX_MINUTES);
  });
});

describe('SessionPlanner', () => {
  const t = (id: number) => ({
    task: { id, subjectId: 7, title: `T${id}`, priority: 'LOW' as const, estimatedMinutes: 10,
            isCompleted: false, completedAt: null, createdAt: 0 },
    minutes: 10,
  });
  it('breaks only between tasks', () => {
    const segs = SessionPlanner.buildSegments([t(1), t(2), t(3)], true, 5);
    assert.deepEqual(segs.map((s) => s.type), ['TASK', 'BREAK', 'TASK', 'BREAK', 'TASK']);
    assert.deepEqual(segs.map((s) => s.orderIndex), [0, 1, 2, 3, 4]);
    assert.equal(segs[1].plannedMs, 5 * 60_000);
  });
  it('no breaks when disabled or single task', () => {
    assert.equal(SessionPlanner.buildSegments([t(1), t(2)], false, 5).length, 2);
    assert.equal(SessionPlanner.buildSegments([t(1)], true, 5).length, 1);
    assert.equal(SessionPlanner.breakCount(1, true), 0);
    assert.equal(SessionPlanner.breakCount(3, true), 2);
  });
});
