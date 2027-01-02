// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QuickAiAction } from '../src/features/training/QuickAiAction';
import { quickCatalog } from '../src/features/training/quickSessionText';
import type { TrainingAiContext } from '../src/features/training/types';

const catalog = quickCatalog([]);
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('shows a calm disclosure summary and supports replying inline to AI clarifying questions', async () => {
  const longModels =
    'openai-compatible / nvidia/nemotron-3.5-super-vl-120b-a12b, gemini / gemini-3.5-flash-lite, groq / openai/gpt-oss-120b';
  const runChat = vi
    .fn()
    .mockResolvedValueOnce({
      provider: 'gemini' as const,
      model: 'demo',
      attempts: [],
      fallbackUsed: false,
      content: JSON.stringify({ missing: '¿Cuántas flexiones hiciste?', exercises: [] }),
    })
    .mockResolvedValueOnce({
      provider: 'gemini' as const,
      model: 'demo',
      attempts: [],
      fallbackUsed: false,
      content: JSON.stringify({
        exercises: [{ name: 'Flexiones', sets: [40], mode: 'reps', pattern: 'push_h' }],
      }),
    });

  const ai: TrainingAiContext = { hasConfiguredModel: true, modelSummary: longModels, runChat };
  const apply = vi.fn();
  let busy = false;

  const render = async () => {
    await act(async () => {
      root.render(
        <QuickAiAction
          ai={ai}
          text="Hice flexiones"
          items={[]}
          catalog={catalog}
          apply={apply}
          busy={busy}
          setBusy={(next) => {
            busy = next;
            void render();
          }}
          onParseLocal={vi.fn()}
        />,
      );
    });
  };

  await render();

  const summary = document.querySelector('summary')!;
  expect(summary.getAttribute('aria-label')).toBe('Qué se envía a la IA');
  expect(summary.textContent?.trim()).toBe('Qué se envía');
  expect(summary.textContent).not.toContain('nemotron');
  expect(summary.textContent).not.toContain('gpt-oss');

  const sendButton = Array.from(document.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('Guardar con IA'),
  )!;
  await act(async () => {
    sendButton.click();
  });
  await act(async () => {
    await Promise.resolve();
  });

  expect(document.body.textContent).toContain('¿Cuántas flexiones hiciste?');
  const replyInput = document.querySelector('input[aria-label="Responder a la IA"]') as HTMLInputElement;
  expect(replyInput).toBeTruthy();

  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(replyInput, '40 en total');
    replyInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const replyButton = Array.from(document.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('Responder'),
  )!;
  await act(async () => {
    replyButton.click();
  });
  await act(async () => {
    await Promise.resolve();
  });

  expect(runChat).toHaveBeenCalledTimes(2);
  expect(runChat.mock.calls[1]?.[0]).toMatchObject({
    messages: [
      { role: 'user', content: 'Hice flexiones' },
      { role: 'assistant', content: '¿Cuántas flexiones hiciste?' },
      { role: 'user', content: '40 en total' },
    ],
  });
  expect(apply).toHaveBeenCalledWith(
    expect.objectContaining({
      items: [expect.objectContaining({ exerciseId: 'ex-pushup', setsCount: 1, repsOrSec: 40 })],
    }),
    true,
  );
});
