import type { ClassSlot } from '@laifos/core';
import { describe, expect, it } from 'vitest';
import {
  computeGridHours,
  formatDurationUntil,
  formatRemaining,
  fromMinutes,
  getLiveSchedule,
  layoutDayOverlaps,
  normalizeCampusUrl,
  subjectHue,
  toMinutes,
} from './campusSchedule';

const makeSlot = (overrides: Partial<ClassSlot>): ClassSlot => ({
  id: 'slot-1',
  title: 'Cálculo diferencial',
  day: 0,
  start: '08:00',
  end: '10:00',
  room: 'Bloque B-204',
  teacher: 'Prof. Morales',
  ...overrides,
});

describe('campusSchedule', () => {
  it('converts time strings and clamps minutes cleanly', () => {
    expect(toMinutes('08:30')).toBe(510);
    expect(fromMinutes(510)).toBe('08:30');
    expect(fromMinutes(-10)).toBe('00:00');
    expect(fromMinutes(2000)).toBe('23:59');
  });

  it('formats durations in natural Spanish', () => {
    expect(formatDurationUntil(15)).toBe('En 15 min');
    expect(formatDurationUntil(60)).toBe('En 1 h');
    expect(formatDurationUntil(80)).toBe('En 1 h 20 min');
    expect(formatRemaining(35)).toBe('Quedan 35 min');
    expect(formatRemaining(70)).toBe('Queda 1 h 10 min');
    expect(formatRemaining(130)).toBe('Quedan 2 h 10 min');
  });

  it('reports empty state when there are no classes', () => {
    expect(getLiveSchedule([], '2026-12-28', 9 * 60)).toMatchObject({
      status: 'empty',
      todayClasses: [],
      current: null,
      nextToday: null,
      nextUpcoming: null,
    });
  });

  it('detects active class with remaining time, progress, and next class today', () => {
    // 2026-12-28 is Monday (day 0)
    const classes = [
      makeSlot({ id: 'a', start: '08:00', end: '10:00', title: 'Cálculo' }),
      makeSlot({ id: 'b', start: '10:30', end: '12:00', title: 'Física' }),
    ];
    const live = getLiveSchedule(classes, '2026-12-28', 8 * 60 + 30);
    expect(live.status).toBe('now');
    expect(live.current?.slot.id).toBe('a');
    expect(live.current?.remainingMinutes).toBe(90);
    expect(live.current?.progress).toBe(25);
    expect(live.nextToday?.slot.id).toBe('b');
    expect(live.nextToday?.startsInMinutes).toBe(120);
  });

  it('detects next class today before it starts', () => {
    const classes = [makeSlot({ id: 'a', start: '10:00', end: '12:00', day: 0 })];
    const live = getLiveSchedule(classes, '2026-12-28', 9 * 60 + 15);
    expect(live.status).toBe('next');
    expect(live.nextToday?.startsInMinutes).toBe(45);
  });

  it('wraps around the week when done for today and labels tomorrow as Mañana', () => {
    const fridayClass = makeSlot({ id: 'fri', day: 4, start: '08:00', end: '10:00' });
    const mondayClass = makeSlot({ id: 'mon', day: 0, start: '09:00', end: '11:00' });

    // Friday evening (2027-01-01 is Friday) -> Monday
    const wrap = getLiveSchedule([fridayClass, mondayClass], '2027-01-01', 18 * 60);
    expect(wrap.status).toBe('done-today');
    expect(wrap.nextUpcoming).toMatchObject({
      slot: mondayClass,
      dayOffset: 3,
      dayLabel: 'Lunes',
    });

    // Monday evening -> Tuesday is Mañana
    const tuesdayClass = makeSlot({ id: 'tue', day: 1, start: '07:00', end: '09:00' });
    const tomorrow = getLiveSchedule([mondayClass, tuesdayClass], '2026-12-28', 18 * 60);
    expect(tomorrow.nextUpcoming).toMatchObject({
      slot: tuesdayClass,
      dayOffset: 1,
      dayLabel: 'Mañana',
    });
  });

  it('packs overlapping classes into side-by-side columns', () => {
    const a = makeSlot({ id: 'a', start: '08:00', end: '10:00' });
    const b = makeSlot({ id: 'b', start: '09:00', end: '11:00' });
    const c = makeSlot({ id: 'c', start: '12:00', end: '14:00' });
    const packed = layoutDayOverlaps([a, b, c]);
    expect(packed).toEqual([
      { slot: a, col: 0, cols: 2 },
      { slot: b, col: 1, cols: 2 },
      { slot: c, col: 0, cols: 1 },
    ]);
  });

  it('auto-fits grid hours with a minimum 6-hour span', () => {
    expect(computeGridHours([])).toEqual({ startHour: 7, endHour: 19 });
    expect(computeGridHours([makeSlot({ start: '10:00', end: '12:00' })])).toEqual({
      startHour: 10,
      endHour: 16,
    });
    expect(computeGridHours([makeSlot({ start: '06:00', end: '21:30' })])).toEqual({
      startHour: 6,
      endHour: 22,
    });
  });

  it('returns deterministic hues and normalizes bare domains without rescuing unsafe schemes', () => {
    expect(subjectHue('Cálculo')).toBe(subjectHue(' cálculo '));
    expect(normalizeCampusUrl('siau.universidad.edu.co')).toBe('https://siau.universidad.edu.co');
    expect(normalizeCampusUrl('https://campus.universidad.edu.co')).toBe('https://campus.universidad.edu.co');
    expect(normalizeCampusUrl('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(normalizeCampusUrl('http://insecure.example')).toBe('http://insecure.example');
    expect(normalizeCampusUrl('   ')).toBe('');
  });
});
