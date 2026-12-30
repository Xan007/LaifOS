import { describe, expect, it } from 'vitest';
import {
  buildBlockCoachPrompt,
  fallbackBlockLines,
  parseBlockCoachScript,
  resolveBlockCheckpoint,
} from './blockCoach';

describe('blockCoach', () => {
  it('builds chill fallback lines with or without a task title', () => {
    const withTask = fallbackBlockLines('Lavar la loza', 5);
    expect(withTask.start).toContain('Lavar la loza');
    expect(withTask.start).toContain('5 minutos');
    expect(withTask.nudges.length).toBeGreaterThanOrEqual(3);

    const free = fallbackBlockLines('', 10);
    expect(free.start).toContain('este bloque');
    expect(free.start).toContain('10 minutos');
  });

  it('parses fenced JSON scripts and rejects malformed or unsafe content', () => {
    const valid = [
      '```json',
      JSON.stringify({
        start: 'Arranca con la loza, cinco minutos y listo.',
        early: 'Sigue con un plato a la vez.',
        halfway: 'Mitad lista, vas muy bien.',
        almost: 'Último minuto, ve cerrando.',
        done: 'Listo, puedes parar sin culpa.',
        nudges: ['Solo enjuaga lo grande.', 'No tiene que quedar perfecto.'],
      }),
      '```',
    ].join('\n');
    expect(parseBlockCoachScript(valid)).toMatchObject({
      start: 'Arranca con la loza, cinco minutos y listo.',
      nudges: ['Solo enjuaga lo grande.', 'No tiene que quedar perfecto.'],
    });

    expect(parseBlockCoachScript('not json')).toBeNull();
    expect(
      parseBlockCoachScript(
        JSON.stringify({
          start: 'Mira https://evil.example',
          early: 'ok',
          halfway: 'ok',
          almost: 'ok',
          done: 'ok',
          nudges: ['ok'],
        }),
      ),
    ).toBeNull();
    expect(
      parseBlockCoachScript(
        JSON.stringify({
          start: 'a'.repeat(180),
          early: 'ok',
          halfway: 'ok',
          almost: 'ok',
          done: 'ok',
          nudges: ['ok'],
        }),
      ),
    ).toBeNull();
  });

  it('includes task and duration in the prompt', () => {
    const prompt = buildBlockCoachPrompt('Recoger el cuarto', 15, 'chill');
    expect(prompt).toContain('Recoger el cuarto');
    expect(prompt).toContain('15 minutos');
  });

  it('resolves checkpoints for 2-min and 10-min blocks', () => {
    // 2-min block (120s)
    expect(resolveBlockCheckpoint(0, 120)).toBe('start');
    expect(resolveBlockCheckpoint(62, 120)).toBe('halfway');
    expect(resolveBlockCheckpoint(105, 120)).toBe('almost');
    expect(resolveBlockCheckpoint(120, 120)).toBe('done');

    // 10-min block (600s)
    expect(resolveBlockCheckpoint(1, 600)).toBe('start');
    expect(resolveBlockCheckpoint(155, 600)).toBe('early');
    expect(resolveBlockCheckpoint(305, 600)).toBe('halfway');
    expect(resolveBlockCheckpoint(560, 600)).toBe('almost');
    expect(resolveBlockCheckpoint(600, 600)).toBe('done');
    expect(resolveBlockCheckpoint(90, 600)).toBeNull();
  });
});
