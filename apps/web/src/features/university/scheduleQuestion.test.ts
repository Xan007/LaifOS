import { describe, expect, it } from 'vitest';
import { scheduleQuestion } from './scheduleQuestion';
import { exampleClasses } from './mocks/schedule';

describe('schedule draft', () => {
  const slots = exampleClasses.map(slot => ({ ...slot, teacher: 'Private' })).reverse();
  it('orders the week and omits rooms and teachers by default', () => {
    const draft = scheduleQuestion(slots, 'Huecos', false);
    expect(draft).not.toContain('Private');
    expect(draft).not.toContain('Aula');
    expect(draft.indexOf('Lunes')).toBeLessThan(draft.indexOf('Viernes'));
    expect(draft).toContain('08:00–09:30');
  });
  it('only adds rooms when requested', () => {
    const draft = scheduleQuestion(slots, 'Salones', true);
    expect(draft).toContain('Aula 201');
    expect(draft).not.toContain('Private');
  });
});
