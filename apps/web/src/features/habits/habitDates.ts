import type { Timing } from '@laifos/core';
import { civil, occurrence } from '../schedule/calendar';
import type { Habit } from './types';

export function habitDates(habit: Habit) {
  return Object.entries(habit.log).flatMap(([date, marks]) =>
    marks.filter(mark => mark !== 'neg').map(() => civil(new Date(date))),
  ).sort();
}

export function habitTiming(habit: Habit): Timing | undefined {
  if (habit.timing) return habit.timing;
  if (habit.rhythm === 'weekly' && habit.days.length) {
    return { repeat: { kind: 'weekdays', days: habit.days } };
  }
}

export function showToday(habit: Habit, today: string) {
  if (habit.paused) return false;
  const timing = habitTiming(habit);
  if (!timing) return true;
  if (timing.until && timing.until < today) return false;
  const log = habitDates(habit);
  return occurrence(timing, log, today).available || (!timing.paused && log.includes(today));
}
