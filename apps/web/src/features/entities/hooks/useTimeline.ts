import { useEffect, useState } from 'react';
import type { EntityState } from '@laifos/entities';
import { canvas, copy, frame } from '../canvas';
import type { Base, Art, Book, Frame, Sequence } from '../types';
const blank = (): Sequence => ({ frames: [frame()], loop: true, fps: 6 });
const push = (f: Frame, art: Art) => ({ art, past: [...f.past.slice(-19), f.art], future: [] });
export function useTimeline(original: Book) {
  const [book, set] = useState<Book>(() => ({ idle: blank(), ...original }));
  const [state, choose] = useState<EntityState>('idle');
  const [index, select] = useState(0);
  const seq = book[state]!,
    frames = seq.frames,
    current = frames[index],
    art = current.art;
  function update(change: Partial<Sequence>) {
    set({ ...book, [state]: { ...seq, ...change } });
  }
  function switchState(value: EntityState) {
    if (!book[value]) set({ ...book, [value]: blank() });
    choose(value);
    select(0);
  }
  function replace(next: Frame, linkAll = false) {
    update({
      frames: frames.map((f, i) => {
        if (i === index) return next;
        if (linkAll || (f.art.linked && next.art.linked && art.base !== next.art.base))
          return push(f, { ...f.art, base: next.art.base, linked: true });
        return f;
      }),
    });
  }
  function change(patch: Partial<Art>, all = false) {
    replace(push(current, { ...art, ...patch }), all);
  }
  function copyDrawing(source: Art, bodyOnly: boolean) {
    if (bodyOnly && source.body) {
      change({ body: copy(source.body) });
      return;
    }
    change({
      linked: false,
      ink: copy(source.ink),
      body: source.body && copy(source.body),
      base: source.base && { ...source.base, image: copy(source.base.image) },
    });
  }
  function history(redo = false) {
    const { past, future } = current;
    if (redo && future.length) replace({ art: future[0], past: [...past, art], future: future.slice(1) });
    if (!redo && past.length)
      replace({ art: past.at(-1)!, past: past.slice(0, -1), future: [art, ...future] });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !document.querySelector('.es-draw')?.clientWidth ||
        !(e.ctrlKey || e.metaKey) ||
        !(e.key === 'z' || e.key === 'y') ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      e.preventDefault();
      history(e.key === 'y' || e.shiftKey);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  function add(duplicate = false) {
    const next = frames.slice();
    const shared = frames.find((f) => f.art.linked)?.art;
    next.splice(
      index + 1,
      0,
      frame(duplicate ? art : { ink: canvas(), base: shared?.base, linked: !!shared }),
    );
    update({ frames: next });
    select(index + 1);
  }
  function move(step: number) {
    const next = frames.slice();
    next.splice(index, 1);
    next.splice(index + step, 0, current);
    update({ frames: next });
    select(index + step);
  }
  function replaceFrames(bases: Base[], fps?: number) {
    if (!bases.length) return;
    const nextFrames = bases.slice(0, 63).map((b) => frame({ ink: canvas(), base: b, linked: false }));
    update({
      frames: nextFrames,
      ...(fps !== undefined ? { fps: Math.max(1, Math.min(16, Math.round(fps))) } : {}),
    });
    select(0);
  }
  function transformAllBases(fn: (b: Base) => Base) {
    update({
      frames: frames.map((f) => (f.art.base ? push(f, { ...f.art, base: fn(f.art.base), linked: false }) : f)),
    });
  }
  function remove() {
    update({ frames: frames.length === 1 ? [frame()] : frames.filter((f) => f !== current) });
    select(Math.max(0, index - 1));
  }
  return {
    book,
    state,
    switchState,
    seq,
    frames,
    index,
    select,
    update,
    add,
    remove,
    move,
    replaceFrames,
    transformAllBases,
    current,
    art,
    history,
    copyDrawing,
    change,
  };
}
export type Timeline = ReturnType<typeof useTimeline>;
