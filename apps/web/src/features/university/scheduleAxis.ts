import type { ClassSlot } from '@laifos/core';
import { toMinutes } from './campusSchedule';

export function scheduleAxis(slots: readonly Pick<ClassSlot, 'start' | 'end'>[]) {
  const times = [...new Set(slots.flatMap(s => [s.start, s.end]))].sort();
  const positions = new Map<string, number>();
  const minutesByTime = times.map(time => ({ time, min: toMinutes(time) }));
  const y = (time: string) => positions.get(time) ?? 0;
  let height = 0;
  let previous = '';
  const labels: string[] = [];
  for (const time of times) {
    if (previous) {
      const busy = slots.some(s => s.start <= previous && s.end >= time);
      const minutes = toMinutes(time) - toMinutes(previous);
      height += busy ? minutes * .75 : Math.min(24, minutes * .55);
    }
    // Keep short classes readable without stretching every other interval.
    for (const slot of slots) {
      if (slot.end === time) height = Math.max(height, y(slot.start) + 82);
    }
    positions.set(time, height);
    const last = labels.at(-1);
    if (slots.some(s => s.start === time) && (!last || height - y(last) >= 36)) labels.push(time);
    previous = time;
  }
  if (previous) labels.push(previous);

  function yAtMinutes(minutes: number): number | null {
    if (minutesByTime.length < 2) return null;
    const first = minutesByTime[0]!;
    const last = minutesByTime[minutesByTime.length - 1]!;
    if (minutes < first.min || minutes > last.min) return null;
    for (let i = 0; i < minutesByTime.length - 1; i += 1) {
      const a = minutesByTime[i]!;
      const b = minutesByTime[i + 1]!;
      if (minutes >= a.min && minutes <= b.min) {
        const span = Math.max(1, b.min - a.min);
        const ratio = (minutes - a.min) / span;
        return y(a.time) + (y(b.time) - y(a.time)) * ratio;
      }
    }
    return null;
  }

  return { y, yAtMinutes, height, labels };
}
