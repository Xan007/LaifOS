import type { Stage } from '@laifos/core';
import { shift } from '../schedule/calendar';
import { diffDays } from './stageProgress';

export type StageRange = Pick<Stage, 'start' | 'end' | 'kind' | 'repeat'>;
export type StageRepeat = NonNullable<Stage['repeat']>;

export function moveRange(range: StageRange, start: string) {
  return { start, end: shift(start, diffDays(range.start, range.end)) };
}

export function anchorDate(range: StageRange) {
  return range.kind === 'countdown' ? range.end : range.start;
}

// Always shift from the original date so February doesn't permanently move the 31st.
export function cycleDate(anchor: string, rule: StageRepeat, index: number) {
  const amount = rule.every * index;
  return rule.unit === 'year' ? shift(anchor, amount * 12, 'month') : shift(anchor, amount, rule.unit);
}

function monthNumber(day: string) {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
}

export function visibleRange(range: StageRange, today: string) {
  const { repeat, start, end, kind } = range;
  if (!repeat || repeat.every < 1) return { start, end };
  const anchor = anchorDate(range);
  const limit = repeat.until && repeat.until < today ? repeat.until : today;
  if (limit <= anchor) return { start, end };

  const monthly = repeat.unit === 'month' || repeat.unit === 'year';
  const distance = monthly ? monthNumber(limit) - monthNumber(anchor) : diffDays(anchor, limit);
  const scale = repeat.unit === 'year' ? 12 : repeat.unit === 'week' ? 7 : 1;
  let index = Math.floor(distance / (repeat.every * scale));
  const at = (i: number) => cycleDate(anchor, repeat, i);
  if (at(index) > limit) index--;

  const current = at(index);
  const next = at(index + 1);
  const hasNext = next.length === 10 && (!repeat.until || next <= repeat.until);
  if (kind === 'countdown') {
    // Keep the target visible through its entire day.
    if (current < today && hasNext) return { start: shift(current, 1), end: next };
    return { start: index ? shift(at(index - 1), 1) : start, end: current };
  }

  const active = moveRange(range, current);
  return active.end < today && hasNext ? moveRange(range, next) : active;
}
