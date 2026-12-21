import {
  starterStates,
  type StarterState,
  starterDraft,
  starterSequence,
  type Starter,
} from '@laifos/entities';
import { canvas, context, frame, drawStroke } from './canvas';
import type { Book } from './types';

function layer(strokes: ReturnType<typeof starterSequence>['frames'][number]['body']) {
  const target = canvas();
  for (const { points, size } of strokes)
    drawStroke(context(target), points, '#F3EFE6', size, false, true, 0.23);
  return target;
}
export function renderSequence(key: Starter, state: StarterState) {
  const { frames, ...clip } = starterSequence(key, state);
  return {
    ...clip,
    frames: frames.map(({ body, ink }) =>
      frame({
        body: layer(body),
        ink: layer(ink),
        linked: false,
      }),
    ),
  };
}
export function starterBook(key: Starter) {
  const original: Book = {};
  for (const state of starterStates) original[state] = renderSequence(key, state);
  return { initial: starterDraft(key, crypto.randomUUID(), new Date().toISOString()), original };
}
