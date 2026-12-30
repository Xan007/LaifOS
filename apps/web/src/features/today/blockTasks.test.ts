import { describe, expect, it } from 'vitest';
import { todoItemSchema } from '@laifos/core';
import { completionChange } from '../plans/taskDates';
import {
  blockPrompt,
  blockTasks,
  buildRollSequence,
  buildSlotStrip,
  clampBlockMax,
  newBlockTask,
  pickSlotFinish,
  randomBlockMinutes,
  recentBlocks,
  rollVerdict,
} from './blockTasks';

const today = '2027-03-01';
const now = today + 'T12:30:00.000Z';

describe('short blocks', () => {
  it('keeps unfinished work first and remembers the duration after a vault round trip', () => {
    const item = todoItemSchema.parse({ ...newBlockTask(' Loza ', 'once', today), blockMinutes: 10 });
    const other = newBlockTask('Aseo', 'once', today);
    expect(blockTasks([other, item], today)[0]).toMatchObject({ text: 'Loza', done: false, blockMinutes: 10 });
    expect(blockTasks([{ ...item, ...completionChange(item, today, now) }], today)).toEqual([]);
  });

  it.each([['day', '2027-03-02'], ['week', '2027-03-08']] as const)('reopens the same task each %s', (frequency, next) => {
    const item = newBlockTask('Aseo', frequency, today);
    const finished = { ...item, ...completionChange(item, today, now) };
    expect(blockTasks([finished], today)).toHaveLength(0);
    expect(blockTasks([finished], next)).toMatchObject([{ id: item.id, done: false, completions: [today] }]);
  });

  it('respects paused tasks and weekly quotas', () => {
    const item = newBlockTask('Aseo', 'once', today);
    expect(blockTasks([{ ...item, timing: { paused: true } }], today)).toEqual([]);
    const quota = { ...item, timing: { repeat: { kind: 'quota', times: 2, period: 'week' } as const } };
    const once = { ...quota, ...completionChange(quota, today, now) };
    expect(blockTasks([once], today)).toHaveLength(1);
    expect(blockTasks([{ ...once, ...completionChange(once, today, now) }], today)).toHaveLength(0);
  });

  it('offers a one-off again without duplicating active or scheduled work', () => {
    const item = { ...newBlockTask('Loza', 'once', today), done: true, blockMinutes: 5 };
    expect(recentBlocks([item, { ...item, id: 'other', text: 'loza' }])).toHaveLength(1);
    expect(recentBlocks([item, newBlockTask('Loza', 'once', today)])).toEqual([]);
    expect(recentBlocks([item, newBlockTask('Loza', 'day', today)])).toEqual([]);
  });

  it('drafts one small next step for the selected block', () => {
    expect(blockPrompt('Loza', 5, false)).toContain('5 minutos');
    expect(blockPrompt('Loza', 5, true)).toContain('próxima');
  });

  it('clamps max available minutes and rolls fresh random durations between 2 and max', () => {
    expect(clampBlockMax(1)).toBe(2);
    expect(clampBlockMax(100)).toBe(60);
    expect(clampBlockMax(15.7)).toBe(15);
    expect(clampBlockMax(Number.NaN)).toBe(15);

    expect(randomBlockMinutes(2, 2, () => 0.9)).toBe(2);
    for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
      const rolled = randomBlockMinutes(10, 5, () => r);
      expect(rolled).toBeGreaterThanOrEqual(2);
      expect(rolled).toBeLessThanOrEqual(10);
      expect(rolled).not.toBe(5);
    }
  });

  it('builds a decelerating roll sequence ending on target without adjacent repeats', () => {
    expect(buildRollSequence(2, 2, 11)).toEqual([2]);
    let call = 0;
    const seq = buildRollSequence(15, 7, 11, () => {
      call += 1;
      return (call * 0.37) % 1;
    });
    expect(seq).toHaveLength(11);
    expect(seq.at(-1)).toBe(7);
    for (let i = 0; i < seq.length; i += 1) {
      expect(seq[i]).toBeGreaterThanOrEqual(2);
      expect(seq[i]).toBeLessThanOrEqual(15);
      if (i > 0) expect(seq[i]).not.toBe(seq[i - 1]);
    }
  });

  it('builds a casino slot strip starting on current and landing dead-center on target', () => {
    expect(buildSlotStrip(2, 2, 2, 24)).toEqual([2, 2, 2]);
    let call = 0;
    const strip = buildSlotStrip(25, 5, 19, 24, () => {
      call += 1;
      return (call * 0.41) % 1;
    });
    expect(strip).toHaveLength(27);
    expect(strip[1]).toBe(5);
    expect(strip[strip.length - 2]).toBe(19);
    for (let i = 0; i < strip.length; i += 1) {
      expect(strip[i]).toBeGreaterThanOrEqual(2);
      expect(strip[i]).toBeLessThanOrEqual(25);
      if (i > 0) expect(strip[i]).not.toBe(strip[i - 1]);
    }
  });

  it('classifies rolled durations with chill Spanish verdicts', () => {
    expect(rollVerdict(2, 25, 0)).toMatchObject({ lucky: true });
    expect(rollVerdict(5, 25, 1)).toMatchObject({ lucky: true });
    expect(rollVerdict(12, 25, 0)).toMatchObject({ lucky: false });
    expect(rollVerdict(23, 25, 2)).toMatchObject({ lucky: false });
    expect(rollVerdict(2, 25, 0).label.length).toBeGreaterThan(0);
  });

  it('picks randomized casino finish styles with bounded suspense durations', () => {
    const seq = (values: number[]) => {
      let i = 0;
      return () => values[i++ % values.length]!;
    };
    const overshoot = pickSlotFinish(seq([0.2, 0.5, 0.5]));
    expect(overshoot.style).toBe('overshoot');
    expect(overshoot.duration).toBeGreaterThanOrEqual(4.1);
    expect(overshoot.duration).toBeLessThanOrEqual(5.1);
    expect(overshoot.offsetFraction).toBeGreaterThan(0);
    expect(overshoot.hangMs).toBeGreaterThan(0);

    const undershoot = pickSlotFinish(seq([0.7, 0.9, 0.2]));
    expect(undershoot.style).toBe('undershoot');
    expect(undershoot.offsetFraction).toBeGreaterThan(0);
    expect(undershoot.hangMs).toBeGreaterThan(0);

    const clean = pickSlotFinish(seq([0.95, 0.0, 0.5]));
    expect(clean).toEqual({ style: 'clean', duration: 4.1, offsetFraction: 0, hangMs: 0 });
  });
});
