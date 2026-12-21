import { setRootStatus, type HabitRoot } from '@laifos/core';

export { setRootStatus };

export function createRoot(
  kind: HabitRoot['kind'],
  text: string,
  parentId?: string,
): HabitRoot {
  return {
    id: crypto.randomUUID(),
    kind,
    text: text.trim(),
    status: 'active',
    createdAt: new Date().toISOString(),
    ...(parentId ? { parentId } : {}),
  };
}

export function updateRoot(
  roots: readonly HabitRoot[],
  id: string,
  patch: Partial<Pick<HabitRoot, 'text' | 'status' | 'kind'>>,
): HabitRoot[] {
  return roots.map((root) => {
    if (root.id !== id) return root;
    const nextText = patch.text !== undefined ? patch.text.trim() : root.text;
    if (!nextText) return root;
    return {
      ...root,
      text: nextText,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    };
  });
}

/**
 * Deletes a root and cleanly re-parents any direct children to the deleted
 * root's own parentId so reply chains never break or leave orphaned entries.
 */
export function deleteRoot(roots: readonly HabitRoot[], id: string): HabitRoot[] {
  const target = roots.find((root) => root.id === id);
  if (!target) return [...roots];
  return roots
    .filter((root) => root.id !== id)
    .map((root) => {
      if (root.parentId !== id) return root;
      const nextParent = target.parentId;
      if (nextParent) return { ...root, parentId: nextParent };
      const { parentId: _removed, ...withoutParent } = root;
      return withoutParent;
    });
}

/**
 * Promotes a root to active focus by moving it to active status (and putting
 * it at the end so it stays visible as the latest active item if desired).
 */
export function activateRoot(roots: readonly HabitRoot[], id: string): HabitRoot[] {
  const target = roots.find((root) => root.id === id);
  if (!target) return [...roots];
  return [
    ...roots.filter((root) => root.id !== id),
    { ...target, status: 'active' },
  ];
}

export function formatRootDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
  });
}

export interface RootNode {
  root: HabitRoot;
  depth: number;
  hasChildren: boolean;
}

/**
 * Flattens roots into visual parent -> child threads so every previous friction
 * and its experiment attempts remain visible together in tree order.
 */
export function buildRootThreads(roots: readonly HabitRoot[]): HabitRoot[][] {
  const byId = new Map(roots.map((root) => [root.id, root]));
  const childrenMap = new Map<string, HabitRoot[]>();
  const topLevel: HabitRoot[] = [];

  for (const root of roots) {
    if (root.parentId && root.parentId !== root.id && byId.has(root.parentId)) {
      const list = childrenMap.get(root.parentId) ?? [];
      list.push(root);
      childrenMap.set(root.parentId, list);
    } else {
      topLevel.push(root);
    }
  }

  // Newest threads first so the latest friction/experiment sits closest to the tree.
  return [...topLevel].reverse().map((head) => {
    const thread: HabitRoot[] = [];
    const visited = new Set<string>();
    const visit = (node: HabitRoot) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      thread.push(node);
      for (const child of childrenMap.get(node.id) ?? []) {
        visit(child);
      }
    };
    visit(head);
    return thread;
  });
}

export function flattenRootThread(thread: readonly HabitRoot[]): RootNode[] {
  const ids = new Set(thread.map((r) => r.id));
  const depthMap = new Map<string, number>();
  const hasChildrenSet = new Set<string>();

  for (const root of thread) {
    if (root.parentId && ids.has(root.parentId)) {
      hasChildrenSet.add(root.parentId);
    }
  }

  const getDepth = (root: HabitRoot, seen = new Set<string>()): number => {
    if (depthMap.has(root.id)) return depthMap.get(root.id)!;
    if (!root.parentId || !ids.has(root.parentId) || seen.has(root.id)) return 0;
    seen.add(root.id);
    const parent = thread.find((r) => r.id === root.parentId);
    const d = parent ? Math.min(3, getDepth(parent, seen) + 1) : 0;
    depthMap.set(root.id, d);
    return d;
  };

  return thread.map((root) => ({
    root,
    depth: getDepth(root),
    hasChildren: hasChildrenSet.has(root.id),
  }));
}
