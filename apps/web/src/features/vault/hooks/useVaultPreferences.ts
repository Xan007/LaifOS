import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import {
  phraseSchema,
  boundarySchema,
  userSettingsSchema,
  type Boundary,
  type Phrase,
  type UserSettings,
  type BoundaryCategory,
  type VaultManager,
} from '@laifos/core';

type Setter<T> = Dispatch<SetStateAction<T>>;
export function useVaultPreferences(
  manager: VaultManager,
  settings: UserSettings,
  setSettings: Setter<UserSettings>,
  phrases: Phrase[],
  setPhrases: Setter<Phrase[]>,
  boundaries: Boundary[],
  setBoundaries: Setter<Boundary[]>,
) {
  const writes = useRef(Promise.resolve());
  const saveSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      const repo = manager.getRepo();
      const task = writes.current.then(async () => {
        const current = await repo.get('user_settings', userSettingsSchema, 'settings');
        const next = userSettingsSchema.parse({
          ...(current ?? settings),
          ...patch,
          id: 'settings',
          updatedAt: new Date().toISOString(),
        });
        await repo.put('user_settings', userSettingsSchema, next, { updatedAt: next.updatedAt });
        if (manager.isUnlocked() && manager.getRepo() === repo) setSettings(next);
      });
      writes.current = task.catch(() => undefined);
      return task;
    },
    [manager, settings, setSettings],
  );

  const addPhrase = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      const now = new Date().toISOString();
      const next = { id: crypto.randomUUID(), text: text.trim(), active: true, createdAt: now, updatedAt: now };
      const repo = manager.getRepo();
      await repo.put('phrase', phraseSchema, next, { updatedAt: now });
      if (manager.isUnlocked() && manager.getRepo() === repo) setPhrases((prev) => [...prev, next]);
    },
    [manager, setPhrases],
  );

  const togglePhrase = useCallback(
    async (id: string) => {
      const item = phrases.find((p) => p.id === id);
      if (!item) return;
      const updated = { ...item, active: !item.active, updatedAt: new Date().toISOString() };
      await manager.getRepo().put('phrase', phraseSchema, updated, { updatedAt: updated.updatedAt });
      setPhrases((prev) => prev.map((p) => (p.id === id ? updated : p)));
    },
    [manager, phrases, setPhrases],
  );

  const deletePhrase = useCallback(
    async (id: string) => {
      await manager.getRepo().softDelete('phrase', phraseSchema, id);
      setPhrases((prev) => prev.filter((p) => p.id !== id));
    },
    [manager, setPhrases],
  );

  const saveBoundary = useCallback(
    async (item: Boundary) => {
      const repo = manager.getRepo();
      await repo.put('boundary', boundarySchema, item, { updatedAt: item.updatedAt });
      if (manager.isUnlocked() && manager.getRepo() === repo)
        setBoundaries((prev) => [...prev.filter((b) => b.id !== item.id), item].sort((a, b) => a.order - b.order));
    },
    [manager, setBoundaries],
  );

  const addBoundary = useCallback(
    async (category: BoundaryCategory, text: string) => {
      if (!text.trim()) return;
      const now = new Date().toISOString();
      await saveBoundary({
        id: crypto.randomUUID(),
        category,
        text: text.trim(),
        active: true,
        order: boundaries.filter((b) => b.category === category).length,
        createdAt: now,
        updatedAt: now,
      });
    },
    [boundaries, saveBoundary],
  );

  const toggleBoundary = useCallback(
    async (id: string) => {
      const item = boundaries.find((b) => b.id === id);
      if (item) await saveBoundary({ ...item, active: !item.active, updatedAt: new Date().toISOString() });
    },
    [boundaries, saveBoundary],
  );

  const updateBoundary = useCallback(
    async (id: string, text: string) => {
      const item = boundaries.find((b) => b.id === id);
      if (item && text.trim())
        await saveBoundary({ ...item, text: text.trim(), updatedAt: new Date().toISOString() });
    },
    [boundaries, saveBoundary],
  );

  const deleteBoundary = useCallback(
    async (id: string) => {
      await manager.getRepo().softDelete('boundary', boundarySchema, id);
      setBoundaries((prev) => prev.filter((item) => item.id !== id));
    },
    [manager, setBoundaries],
  );

  const moveBoundary = useCallback(
    async (id: string, direction: -1 | 1) => {
      const target = boundaries.find((b) => b.id === id);
      if (!target) return;
      const sameCategory = boundaries
        .filter((b) => b.category === target.category)
        .sort((a, b) => a.order - b.order);
      const index = sameCategory.findIndex((b) => b.id === id);
      const swapIndex = index + direction;
      if (index < 0 || swapIndex < 0 || swapIndex >= sameCategory.length) return;

      const reordered = [...sameCategory];
      const [moved] = reordered.splice(index, 1);
      if (!moved) return;
      reordered.splice(swapIndex, 0, moved);

      const now = new Date().toISOString();
      const repo = manager.getRepo();
      const normalized = reordered.map((item, idx) => ({ ...item, order: idx, updatedAt: now }));
      await Promise.all(
        normalized.map((item) => repo.put('boundary', boundarySchema, item, { updatedAt: item.updatedAt })),
      );
      if (!manager.isUnlocked() || manager.getRepo() !== repo) return;
      setBoundaries((prev) =>
        [...prev.filter((b) => b.category !== target.category), ...normalized].sort((a, b) => a.order - b.order),
      );
    },
    [manager, boundaries, setBoundaries],
  );

  return {
    saveSettings,
    addPhrase,
    togglePhrase,
    deletePhrase,
    addBoundary,
    toggleBoundary,
    updateBoundary,
    deleteBoundary,
    moveBoundary,
  };
}
