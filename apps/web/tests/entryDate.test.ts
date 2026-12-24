import { describe, expect, it } from 'vitest';
import { journalDate } from '@laifos/core';
import { buildEntryTimestamp, extractLocalTime } from '../src/features/journal/entryDate';

describe('entry date helpers', () => {
  it('extracts local HH:MM and falls back to 12:00 when missing or invalid', () => {
    const sample = new Date(2026, 11, 22, 9, 5, 30, 0).toISOString();
    expect(extractLocalTime(sample)).toBe('09:05');
    expect(extractLocalTime(undefined)).toBe('12:00');
    expect(extractLocalTime('not-a-date')).toBe('12:00');
  });

  it('keeps existing seconds and milliseconds when only the date changes', () => {
    const existing = new Date(2026, 11, 22, 14, 30, 42, 321).toISOString();
    const updated = buildEntryTimestamp('2026-12-20', '14:30', existing);
    const parsed = new Date(updated);

    expect(journalDate(updated)).toBe('2026-12-20');
    expect(parsed.getHours()).toBe(14);
    expect(parsed.getMinutes()).toBe(30);
    expect(parsed.getSeconds()).toBe(42);
    expect(parsed.getMilliseconds()).toBe(321);
  });

  it('resets seconds and milliseconds when the time is adjusted', () => {
    const existing = new Date(2026, 11, 22, 14, 30, 42, 321).toISOString();
    const updated = buildEntryTimestamp('2026-12-20', '21:15', existing);
    const parsed = new Date(updated);

    expect(journalDate(updated)).toBe('2026-12-20');
    expect(parsed.getHours()).toBe(21);
    expect(parsed.getMinutes()).toBe(15);
    expect(parsed.getSeconds()).toBe(0);
    expect(parsed.getMilliseconds()).toBe(0);
  });

  it('builds a valid local timestamp without an existing createdAt', () => {
    const updated = buildEntryTimestamp('2026-01-05', '12:00');
    expect(journalDate(updated)).toBe('2026-01-05');
    expect(new Date(updated).getHours()).toBe(12);
    expect(new Date(updated).getMinutes()).toBe(0);
  });
});
