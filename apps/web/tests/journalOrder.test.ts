import { describe, expect, it } from 'vitest';
import { journalDays, newestFirst } from '../src/features/journal/journalOrder';

const entry = (id: string, date: string, hour: number) => ({
  id, date, createdAt: date + 'T' + String(hour).padStart(2, '0') + ':00:00Z',
});
const first = entry('first', '2025-12-31', 23);
const morning = entry('morning', '2026-01-02', 8);
const evening = entry('evening', '2026-01-02', 19);
const last = entry('last', '2026-02-01', 10);
const input = [morning, last, first, evening];

describe('journal timeline', () => {
  it('keeps older edits in place and orders multiple entries by creation time', () => {
    const edited = input.map((item) => ({ ...item, updatedAt: item === first ? last.createdAt : item.createdAt }));
    expect(edited.sort(newestFirst).map((item) => item.id)).toEqual(['last', 'evening', 'morning', 'first']);
  });
  it('skips empty dates in both directions and keeps every same-day entry', () => {
    const result = journalDays(input, morning);
    expect(result.previous).toBe(first);
    expect(result.next).toBe(last);
    expect(result.position).toBe(2);
    expect(result.sameDay).toEqual([evening, morning]);
    expect(journalDays(input, first).next).toBe(evening);
    expect(input[0]).toBe(morning);
  });
  it('disables only the missing direction and never wraps', () => {
    expect(journalDays(input, first).previous).toBeUndefined();
    expect(journalDays(input, last).next).toBeUndefined();
    expect(journalDays([evening, morning], morning)).toMatchObject({ previous: undefined, next: undefined });
  });
  it('uses local dates and breaks ties deterministically', () => {
    const local = { ...first, date: '2026-01-01' };
    expect([morning, local, { ...local, id: 'another' }].sort(newestFirst).map((item) => item.id))
      .toEqual(['morning', 'another', 'first']);
  });
});
