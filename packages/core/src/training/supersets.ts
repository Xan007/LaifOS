import type { WorkoutTemplateExercise } from "../schemas/training.ts";

export type SupersetKind = "pair" | "circuit";

export interface SupersetGroupInfo {
  groupId: string;
  kind: SupersetKind;
  labelEs: string;
  indices: number[];
  position: number;
  isFirst: boolean;
  isLast: boolean;
}

export interface GroupableItem {
  groupId?: string;
}

export interface PostSetItem extends GroupableItem {
  sets: ReadonlyArray<{ completed: boolean }>;
}

export type PostSetAdvance =
  | { action: "jump"; targetIdx: number }
  | { action: "rest"; targetIdx: number; nextRoundNumber?: number; nextExerciseIdx?: number };

/**
 * Detects consecutive blocks of length >= 2 sharing the same non-empty `groupId`.
 * Orphan singletons are ignored so the UI stays silent unless actually grouped.
 */
export function getSupersetGroups(
  items: readonly GroupableItem[],
): Map<number, SupersetGroupInfo> {
  const result = new Map<number, SupersetGroupInfo>();
  let i = 0;
  while (i < items.length) {
    const rawId = items[i]?.groupId?.trim();
    if (!rawId) {
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < items.length && items[j]?.groupId?.trim() === rawId) {
      j += 1;
    }
    const len = j - i;
    if (len >= 2) {
      const indices: number[] = [];
      for (let k = i; k < j; k += 1) indices.push(k);
      const kind: SupersetKind = len === 2 ? "pair" : "circuit";
      const labelEs = kind === "pair" ? "En pareja" : "Circuito";
      indices.forEach((idx, pos) => {
        result.set(idx, {
          groupId: rawId,
          kind,
          labelEs,
          indices,
          position: pos,
          isFirst: pos === 0,
          isLast: pos === len - 1,
        });
      });
    }
    i = j;
  }
  return result;
}

/**
 * Removes `groupId` from any item that is no longer part of a consecutive group of >= 2.
 */
export function normalizeSupersetGroups<T extends GroupableItem>(items: readonly T[]): T[] {
  const groups = getSupersetGroups(items);
  return items.map((item, idx) => {
    const hasId = Boolean(item.groupId?.trim());
    if (hasId && !groups.has(idx)) {
      const copy = { ...item };
      delete copy.groupId;
      return copy;
    }
    return item;
  });
}

function generateGroupId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `grp-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Links item at `index` with item at `index + 1` into a shared consecutive group.
 * Merges adjacent existing groups cleanly when linking two blocks together.
 */
export function linkExerciseWithNext<T extends GroupableItem>(
  items: readonly T[],
  index: number,
  newGroupId?: string,
): T[] {
  if (index < 0 || index >= items.length - 1) return [...items];
  const currentId = items[index]?.groupId?.trim();
  const nextId = items[index + 1]?.groupId?.trim();
  const targetId = currentId || nextId || newGroupId || generateGroupId();

  const updated = items.map((item, idx) => {
    const id = item.groupId?.trim();
    if (idx === index || idx === index + 1) {
      return { ...item, groupId: targetId };
    }
    if (nextId && nextId !== targetId && id === nextId) {
      return { ...item, groupId: targetId };
    }
    return item;
  });
  return normalizeSupersetGroups(updated);
}

/**
 * Unlinks the item at `index` from its group and cleans up any orphaned singletons.
 */
export function unlinkExercise<T extends GroupableItem>(items: readonly T[], index: number): T[] {
  if (index < 0 || index >= items.length) return [...items];
  const updated = items.map((item, idx) => {
    if (idx !== index) return item;
    const copy = { ...item };
    delete copy.groupId;
    return copy;
  });
  return normalizeSupersetGroups(updated);
}

export function isLinkedWithNext(items: readonly GroupableItem[], index: number): boolean {
  if (index < 0 || index >= items.length - 1) return false;
  const a = items[index]?.groupId?.trim();
  const b = items[index + 1]?.groupId?.trim();
  return Boolean(a && b && a === b);
}

/**
 * Decides whether completing a set jumps silently to the next exercise in a superset/circuit
 * or starts a rest timer (optionally hinting the next round back at the first exercise).
 */
export function resolvePostSetAdvance(
  items: readonly PostSetItem[],
  currentIdx: number,
  completedSetIdx: number,
): PostSetAdvance {
  const groups = getSupersetGroups(items);
  const group = groups.get(currentIdx);
  if (!group) return { action: "rest", targetIdx: currentIdx };

  const afterMembers = group.indices.slice(group.position + 1);
  for (const memberIdx of afterMembers) {
    const member = items[memberIdx];
    if (member && member.sets.some((s) => !s.completed)) {
      return { action: "jump", targetIdx: memberIdx };
    }
  }

  const firstIdx = group.indices[0]!;
  const firstMember = items[firstIdx];
  const hasMoreRounds = firstMember ? firstMember.sets.some((s) => !s.completed) : false;
  if (hasMoreRounds) {
    return {
      action: "rest",
      targetIdx: firstIdx,
      nextRoundNumber: completedSetIdx + 2,
      nextExerciseIdx: firstIdx,
    };
  }

  return { action: "rest", targetIdx: currentIdx };
}

export type TemplateExerciseGroup = WorkoutTemplateExercise;
