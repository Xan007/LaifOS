import { describe, expect, it } from 'vitest';
import {
  computeRubberOffset,
  isBlockedSwipeTarget,
  shouldCommitSwipe,
} from './hooks/useSubTabSwipe';

describe('useSubTabSwipe helpers', () => {
  it('computes damped tracking inside range and stronger rubber-band at edges', () => {
    expect(computeRubberOffset(-100, false)).toBeCloseTo(-32, 1);
    expect(computeRubberOffset(100, false)).toBeCloseTo(32, 1);
    const edgeOffset = computeRubberOffset(100, true);
    expect(edgeOffset).toBeGreaterThan(0);
    expect(edgeOffset).toBeLessThanOrEqual(28);
    expect(computeRubberOffset(-100, true)).toBeLessThan(0);
  });

  it('commits on distance threshold or velocity flick, rejecting tiny slow drags', () => {
    expect(shouldCommitSwipe(-56, -0.1, 52, 0.35)).toBe(true);
    expect(shouldCommitSwipe(56, 0.1, 52, 0.35)).toBe(true);
    expect(shouldCommitSwipe(-28, -0.45, 52, 0.35)).toBe(true);
    expect(shouldCommitSwipe(-18, -0.9, 52, 0.35)).toBe(false);
    expect(shouldCommitSwipe(-35, -0.15, 52, 0.35)).toBe(false);
  });

  it('blocks targets inside data-no-swipe, form inputs, canvas, and focused contenteditable', () => {
    const FakeEl = class {
      parentElement: InstanceType<typeof FakeEl> | null = null;
      scrollWidth = 100;
      clientWidth = 100;
      private blocked: boolean;
      private editable: boolean;
      constructor(blocked: boolean, editable = false) {
        this.blocked = blocked;
        this.editable = editable;
      }
      closest(selector: string) {
        if (selector === '[contenteditable="true"]') return this.editable ? this : null;
        return this.blocked ? this : null;
      }
      contains(node: unknown) {
        return node === this;
      }
    };
    const origElement = globalThis.Element;
    const origNode = globalThis.Node;
    const origDoc = globalThis.document;
    (globalThis as unknown as { Element: unknown }).Element = FakeEl;
    (globalThis as unknown as { Node: unknown }).Node = FakeEl;
    try {
      expect(isBlockedSwipeTarget(new FakeEl(true) as unknown as EventTarget, null)).toBe(true);
      expect(isBlockedSwipeTarget(new FakeEl(false) as unknown as EventTarget, null)).toBe(false);
      expect(isBlockedSwipeTarget(null, null)).toBe(false);
      const editableEl = new FakeEl(false, true);
      (globalThis as unknown as { document: unknown }).document = { activeElement: null };
      expect(isBlockedSwipeTarget(editableEl as unknown as EventTarget, null)).toBe(false);
      (globalThis as unknown as { document: unknown }).document = { activeElement: editableEl };
      expect(isBlockedSwipeTarget(editableEl as unknown as EventTarget, null)).toBe(true);
    } finally {
      (globalThis as unknown as { Element: unknown }).Element = origElement;
      (globalThis as unknown as { Node: unknown }).Node = origNode;
      (globalThis as unknown as { document: unknown }).document = origDoc;
    }
  });
});
