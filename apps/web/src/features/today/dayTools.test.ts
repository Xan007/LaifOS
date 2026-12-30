import { describe, expect, it } from 'vitest';
import { campusLinkSchema, classSlotSchema, stageRecordSchema, stageSchema } from '@laifos/core';
import { stageMetrics, stageProgress } from './stageProgress';

describe('day tools', () => {
  const range = { start: '2028-02-28', end: '2028-03-06' };
  it('counts local calendar days inclusively across leap day and clamps outside the range', () => {
    expect(stageProgress(range, '2028-02-27').percent).toBe(0);
    expect(stageProgress(range, '2028-02-29')).toMatchObject({ day: 2, total: 8, percent: 25 });
    expect(stageProgress(range, range.end)).toMatchObject({ week: 2, percent: 100 });
    expect(stageProgress(range, '2028-03-20').percent).toBe(100);
    expect(stageProgress({ ...range, end: range.start }, range.start).percent).toBe(100);
  });

  it('computes countdown and stage metrics accurately', () => {
    const countdown = { start: '2028-02-28', end: '2028-03-06', kind: 'countdown' as const };
    expect(stageMetrics(countdown, '2028-02-29')).toMatchObject({
      state: 'active',
      daysLeft: 6,
      headline: 'Faltan 6 días',
      heroNumber: '6',
    });
    expect(stageMetrics(countdown, '2028-03-05')).toMatchObject({
      state: 'active',
      daysLeft: 1,
      headline: 'Mañana',
    });
    expect(stageMetrics(countdown, '2028-03-06')).toMatchObject({
      state: 'today',
      daysLeft: 0,
      headline: 'Es hoy',
      heroNumber: 'Hoy',
    });
    expect(stageMetrics(countdown, '2028-03-09')).toMatchObject({
      state: 'ended',
      daysLeft: -3,
      headline: 'Pasó hace 3 días',
    });

    expect(stageMetrics({ start: '2028-03-04', end: '2028-03-14', kind: 'stage' }, '2028-03-01')).toMatchObject({
      state: 'upcoming',
      daysUntilStart: 3,
      headline: 'Empieza en 3 días',
    });
  });

  it('allows multiple custom stage and countdown ids with visual styles while guarding academic-term', () => {
    const now = new Date().toISOString();
    const legacy = stageSchema.parse({ id: 'current-stage', title: 'Vacaciones', ...range, updatedAt: now });
    expect(legacy.id).toBe('current-stage');

    const countdown = stageRecordSchema.parse({
      id: 'pkg-01',
      title: 'Llega pedido',
      start: '2028-02-28',
      end: '2028-03-05',
      kind: 'countdown',
      visual: 'orb',
      colorHue: 235,
      updatedAt: now,
    });
    expect(countdown).toMatchObject({ id: 'pkg-01', kind: 'countdown', visual: 'orb', colorHue: 235 });

    expect(stageSchema.safeParse({ id: 'academic-term', title: 'No', ...range, updatedAt: now }).success).toBe(false);
    expect(stageSchema.safeParse({ id: 'bad-visual', title: 'No', ...range, visual: 'neon', updatedAt: now }).success).toBe(false);
  });

  it('rejects impossible dates, unsafe links and reversed hours', () => {
    expect(stageSchema.safeParse({ id: 'current-stage', title: 'Etapa', ...range, end: '2028-02-30',
      updatedAt: new Date().toISOString() }).success).toBe(false);
    for (const url of ['javascript:void(0)', 'https://user:password@example.invalid', 'bad']) {
      expect(campusLinkSchema.safeParse({ id: 'x', title: 'Campus', url }).success).toBe(false);
    }
    expect(classSlotSchema.safeParse({ id: 'x', title: 'Clase', day: 0, start: '09:00', end: '08:00', room: '', teacher: '' }).success).toBe(false);
  });
});
