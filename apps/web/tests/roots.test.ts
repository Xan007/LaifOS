import { describe, expect, it } from 'vitest';
import type { HabitRoot } from '@laifos/core';
import {
  activateRoot,
  buildRootThreads,
  deleteRoot,
  flattenRootThread,
  updateRoot,
} from '../src/features/habits/rootHelpers';

const sample: HabitRoot[] = [
  { id: 'r1', kind: 'friction', text: 'Me da sueño', status: 'crossed', createdAt: '2026-12-10T10:00:00.000Z' },
  { id: 'r2', kind: 'experiment', text: 'Tomar agua antes', status: 'active', parentId: 'r1', createdAt: '2026-12-11T10:00:00.000Z' },
  { id: 'r3', kind: 'experiment', text: 'Caminar 5 minutos', status: 'active', parentId: 'r2', createdAt: '2026-12-12T10:00:00.000Z' },
];

describe('habit roots helpers', () => {
  it('updates root text, kind, and status while rejecting blank text', () => {
    const edited = updateRoot(sample, 'r2', { text: '  Agua fría antes  ', status: 'working' });
    expect(edited.find((r) => r.id === 'r2')).toMatchObject({
      text: 'Agua fría antes',
      status: 'working',
    });

    const unchanged = updateRoot(sample, 'r2', { text: '   ' });
    expect(unchanged.find((r) => r.id === 'r2')?.text).toBe('Tomar agua antes');
  });

  it('re-parents direct children when deleting a middle root', () => {
    const next = deleteRoot(sample, 'r2');
    expect(next.map((r) => r.id)).toEqual(['r1', 'r3']);
    expect(next.find((r) => r.id === 'r3')?.parentId).toBe('r1');
  });

  it('removes parentId when deleting the root ancestor', () => {
    const next = deleteRoot(sample, 'r1');
    expect(next.find((r) => r.id === 'r2')?.parentId).toBeUndefined();
  });

  it('activates a previous root as the latest active focus', () => {
    const next = activateRoot(sample, 'r1');
    expect(next[next.length - 1]).toMatchObject({ id: 'r1', status: 'active' });
  });

  it('groups roots into visible parent-child threads with accurate depth', () => {
    const extra: HabitRoot = {
      id: 'r4',
      kind: 'friction',
      text: 'Olvido en fines de semana',
      status: 'active',
      createdAt: '2026-12-13T10:00:00.000Z',
    };
    const threads = buildRootThreads([...sample, extra]);
    expect(threads).toHaveLength(2);
    expect(threads[0].map((r) => r.id)).toEqual(['r4']);
    expect(threads[1].map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);

    const flat = flattenRootThread(threads[1]);
    expect(flat.map((n) => [n.root.id, n.depth])).toEqual([
      ['r1', 0],
      ['r2', 1],
      ['r3', 2],
    ]);
  });
});
