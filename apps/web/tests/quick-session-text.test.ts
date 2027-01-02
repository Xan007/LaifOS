import { interpretTraining } from '../src/features/training/quickSessionAi';
import type { TrainingAiContext } from '../src/features/training/types';
import { expect, it, vi } from 'vitest';
import { buildQuickSession, computeMuscleReadiness, workoutSessionSchema } from '@laifos/core';
import { quickCatalog, parseQuickText } from '../src/features/training/quickSessionText';
import { computeSessionPrHighlights } from '../src/features/training/trainingSessionHelpers';
import { recordTrainingLeaf } from '../src/features/habits/TrainingTree';
import type { Habit } from '../src/features/habits/types';

const exercises = quickCatalog([]);
const parse = (text: string) => parseQuickText(text, exercises, []);
const session = buildQuickSession({ day: 'yesterday', exercises,
  items: parse('Hice 3x10 flexiones y 30 segundos de plancha').items });

it('logs reps and holds locally using the same IDs as routine exercises', () => {
  expect(workoutSessionSchema.parse(session).entries.map(e => e.exerciseId)).toEqual(['ex-pushup', 'ex-plank']);
  expect(session.entries[0]?.sets.map(set => set.repsOrSec)).toEqual([10, 10, 10]);
  expect(session.entries[1]?.sets[0]?.repsOrSec).toBe(30);
  const next = buildQuickSession({ day: 'today', exercises,
    items: parse('Flexiones 12, 8 flexiones y 1 minuto de plancha').items });
  expect(next.entries[0]?.sets.map(set => set.repsOrSec)).toEqual([12, 8]);
  expect(computeSessionPrHighlights(next, exercises, [session]).map(pr => pr.value)).toEqual([12, 60]);
  expect(computeMuscleReadiness([next], exercises, [])).not.toEqual(computeMuscleReadiness([], exercises, []));
});

it('keeps unknown or conflicting quantities for review', () => {
  const result = parse('3 series de 8 sentadillas, salto, 15 segundos de flexiones, 0 dominadas');
  expect(result.items).toMatchObject([{ exerciseId: 'ex-squat', setsCount: 3, repsOrSec: 8 }]);
  expect(result.pending).toBe('salto, 15 segundos de flexiones, 0 dominadas');
});

it('marks the local session day once and preserves existing leaves', () => {
  const date = new Date(session.finishedAt).toDateString();
  const record = vi.fn();
  recordTrainingLeaf({ log: {} } as Habit, session, record);
  expect(record).toHaveBeenCalledWith(expect.objectContaining({ leaf: 'full' }), date);
  recordTrainingLeaf({ log: { [date]: ['minimal'] } } as Habit, session, record);
  expect(record).toHaveBeenCalledTimes(1);
});

function interpret(content: string) {
  const ai: TrainingAiContext = {
    hasConfiguredModel: true, modelSummary: 'demo',
    runChat: async request => {
      expect(request.messages).toEqual([{ role: 'user', content: 'Mi entreno' }]);
      return { provider: 'gemini', model: 'demo', attempts: [], fallbackUsed: false, content };
    },
  };
  return interpretTraining('Mi entreno', ai, new AbortController().signal, exercises, []);
}

it('maps AI proposals to existing exercises and validates new ones', async () => {
  const result = await interpret(JSON.stringify({ day: 'yesterday', feel: 'tired', exercises: [
    { name: 'Flexiones', sets: [12, 8], mode: 'reps', pattern: 'push_h' },
    { name: 'Pausa abdominal', sets: [30], mode: 'hold', pattern: 'core', primaryMuscles: ['abs'] },
  ] }));
  expect(result).toMatchObject({ day: 'yesterday', feel: 'tired', items: [
    { exerciseId: 'ex-pushup', detailedSets: [12, 8] }, { mode: 'hold', repsOrSec: 30 },
  ], additions: [{ name: 'Pausa abdominal', primaryMuscles: ['abs'] }] });
});

it('asks for missing counts and rejects invalid AI responses without partial saves', async () => {
  expect(await interpret('{"missing":"¿Cuántas?","exercises":[]}')).toEqual({ question: '¿Cuántas?' });
  await expect(interpret('{"exercises":[{"name":"Plancha","sets":[10],"mode":"reps","pattern":"core"}]}')).rejects.toThrow();
  await expect(interpret('{"exercises":[]}')).rejects.toThrow();
});

it('passes multi-turn history when resolving a follow-up answer', async () => {
  const history = [
    { role: 'user' as const, content: 'Hice flexiones' },
    { role: 'assistant' as const, content: '¿Cuántas flexiones hiciste?' },
  ];
  const runChat = vi.fn(async () => ({
    provider: 'gemini' as const,
    model: 'demo',
    attempts: [],
    fallbackUsed: false,
    content: JSON.stringify({
      exercises: [{ name: 'Flexiones', sets: [40], mode: 'reps', pattern: 'push_h' }],
    }),
  }));
  const ai: TrainingAiContext = { hasConfiguredModel: true, modelSummary: 'demo', runChat };
  const result = await interpretTraining('40 en total', ai, new AbortController().signal, exercises, [], history);
  expect(runChat).toHaveBeenCalledWith(expect.objectContaining({
    messages: [...history, { role: 'user', content: '40 en total' }],
  }));
  expect(result).toMatchObject({
    items: [{ exerciseId: 'ex-pushup', setsCount: 1, repsOrSec: 40 }],
  });
});
