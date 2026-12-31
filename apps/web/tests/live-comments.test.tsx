// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS, DEFAULT_WORKOUT_VOICE_PREFS } from '@laifos/core';
import { blockPrompt, commentMarks, generateComments, parseComments } from '../src/lib/voice-engine/live-comments';
import { LiveCommentChoice } from '../src/features/training/LiveCommentChoice';
import { useLiveComments, type LiveCommentControl } from '../src/features/training/hooks/useLiveComments';

vi.mock('../src/features/chat/chatConsent', () => ({ recipients: () => [{ provider: 'mock', model: 'mock' }] }));
vi.mock('../src/features/vault/vaultAccess', () => ({
  useOptionalVault: () => ({ settings: DEFAULT_USER_SETTINGS, status: 'unlocked' }),
}));
vi.mock('../src/lib/voice-engine/live-comments', async importOriginal => ({
  ...await importOriginal<typeof import('../src/lib/voice-engine/live-comments')>(),
  generateComments: vi.fn(),
}));

const block = { ejercicio: 'Plancha', modo: 'hold', serie: 1, total: 3, segundos: 40 };
const plan = [blockPrompt(block), blockPrompt({ ...block, serie: 2 })];
const coach = {
  prefs: DEFAULT_WORKOUT_VOICE_PREFS, announceComment: vi.fn(), announceCheer: vi.fn(),
  prepareComments: vi.fn(), stop: vi.fn(),
};
let root: Root;
let control: LiveCommentControl | undefined;
function Clock({ remaining, serie, paused }: { remaining: number; serie: number; paused: boolean }) {
  control = useLiveComments(coach, plan, { ...block, serie }, remaining, paused);
  return null;
}
async function tick(remaining: number, serie = 1, paused = false) {
  await act(async () => root.render(<Clock remaining={remaining} serie={serie} paused={paused} />));
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  vi.mocked(generateComments).mockResolvedValue(['Ritmo tranquilo.']);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('sends only the approved row, speaks once, suppresses repeated lines and rejects a new context', async () => {
  await tick(40000);
  expect(generateComments).not.toHaveBeenCalled();
  await act(async () => control!.activate(false));
  expect(generateComments).toHaveBeenCalledWith(DEFAULT_USER_SETTINGS, plan[0], 1, expect.any(AbortSignal));
  await tick(28000);
  await tick(27500);
  expect(coach.announceComment).toHaveBeenCalledWith('Ritmo tranquilo.', false);
  expect(coach.prepareComments).not.toHaveBeenCalled();
  await tick(40000, 2);
  await tick(28000, 2);
  await tick(40000, 3);
  expect(generateComments).toHaveBeenCalledTimes(2);
  expect(coach.announceComment).toHaveBeenCalledTimes(1);
  await act(async () => control!.disable());
  expect(control!.active).toBe(false);
});

it('aborts a slow reply on pause, ignores it after a skip and never speaks retroactively', async () => {
  let resolve!: (value: string[]) => void;
  vi.mocked(generateComments).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await tick(40000);
  await act(async () => control!.activate(false));
  const signal = vi.mocked(generateComments).mock.calls[0]![3];
  await tick(32000, 1, true);
  expect(signal.aborted).toBe(true);
  await tick(26000, 2);
  await act(async () => resolve(['Frase vencida.']));
  expect(coach.announceComment).not.toHaveBeenCalled();
  expect(generateComments).toHaveBeenCalledTimes(1);
});

it('revokes the grant on mute and never sends unrelated fields from an exercise', async () => {
  const full = { ...block, note: 'Private', loadNote: 'Private', history: 'Private' };
  expect(blockPrompt(full)).toBe(plan[0]);
  await tick(40000);
  await act(async () => control!.activate(false));
  const prefs = coach.prefs;
  try {
    coach.prefs = { ...prefs, mode: 'muted' };
    await tick(35000);
    expect(control).toBeUndefined();
    expect(vi.mocked(generateComments).mock.calls[0]![3].aborted).toBe(true);
    coach.prefs = prefs;
    await tick(28000);
    expect(control?.active).toBe(false);
    expect(coach.announceComment).not.toHaveBeenCalled();
  } finally {
    coach.prefs = prefs;
  }
});

it('shows the exact request and waits for explicit approval before cloud synthesis', async () => {
  const activate = vi.fn();
  await act(async () => root.render(<LiveCommentChoice control={{
    plan, activate, route: 'Modelo de prueba', voices: 'Fish', disable: vi.fn(), active: false, status: '',
  }} />));
  const summary = document.querySelector('summary')!;
  await act(async () => summary.click());
  expect(document.body.textContent).toContain(plan[0]);
  expect(document.body.textContent).toContain('Modelo de prueba');
  expect(document.body.textContent).toContain('No se detectó una voz local');
  expect(activate).not.toHaveBeenCalled();
  const button = Array.from(document.querySelectorAll('button')).find(el => el.textContent === 'Activar con voz en línea');
  await act(async () => button!.click());
  expect(activate).toHaveBeenCalledWith(true);
});

it('reserves time for all clock alerts', () => {
  for (let duration = 5; duration <= 3600; duration++) {
    for (const mark of commentMarks(duration)) {
      expect(mark).toBeGreaterThan(5);
      if (duration >= 25) expect(Math.abs(duration / 2 - mark)).toBeGreaterThanOrEqual(5);
      if (duration >= 30) expect(mark).toBeGreaterThanOrEqual(15);
      if (duration >= 55) expect(Math.abs(30 - mark)).toBeGreaterThanOrEqual(5);
    }
  }
  expect(commentMarks(20)).toHaveLength(1);
  expect(commentMarks(5)).toHaveLength(0);
});

it('does not accept invented clock cues, instructions embedded in markup, or inconsistent batches', () => {
  for (const text of ['["Quedan diez segundos"]', '["Faltan 5"]', '["<audio>"]', '[]', '["A","B"]']) {
    expect(parseComments(text, 1)).toBeUndefined();
  }
  expect(parseComments('["Ritmo tranquilo."]', 1)).toEqual(['Ritmo tranquilo.']);
});
