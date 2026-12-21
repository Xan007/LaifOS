import type { TodoItem } from '@laifos/core';
import { occurrence, sunday } from '../schedule/calendar';
import type { Horizon } from './types';

export function taskView(item: TodoItem, today: string) {
  const { timing, completions } = item;
  if (!timing?.repeat) return item;
  const status = occurrence(timing, completions, today);
  return item.done && (status.met || status.ended) ? item : { ...item, done: false };
}

export function matches(item: TodoItem, filter: Horizon, today: string) {
  const { timing, bucket, done } = item;
  if (filter === 'done') return done;
  if (filter === 'upcoming' && timing) {
    const { next, ended } = occurrence(timing, item.completions, today);
    return !!next && next > today && !timing.paused && !ended;
  }
  if (done) return false;
  if (filter === 'all') return true;
  if (!timing) return filter === bucket;
  const { next, available, ended } = occurrence(timing, item.completions, today);
  if (filter === 'someday') return !!timing.paused || ended;
  if (filter === 'today') return available;
  return !timing.paused && !ended && !!next && next <= sunday(today);
}
