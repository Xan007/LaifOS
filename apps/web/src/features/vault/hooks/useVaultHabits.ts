import { civil } from '../../schedule/calendar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dailyLeaf, updateHabitLeaf, deleteHabitLeaf, validLeafDate, type EncryptedRepo,
  habitLogSchema,
  habitSchema,
  type Habit as CoreHabit,
  type HabitLog as CoreHabitLog,
} from '@laifos/core';
import { dayKey } from '../../habits/dates';
import {
  buildLogId,
  buildNewCoreHabit,
  mergeHabitPatch,
  reconcileHabitAfterLogChange,
  toUiHabit,
} from '../../habits/habitStoreHelpers';
import type { Habit, HabitDraft, RecordAction } from '../../habits/types';
import { useVault } from '../VaultContext';

export function useVaultHabits() {
  const { agentRevision, status, getRepo } = useVault();
  return useHabitStore(status === 'unlocked' ? getRepo : undefined, agentRevision);
}

export function useHabitStore(getRepo?: () => EncryptedRepo, revision: Record<string, number> = {}) {
  const repo = useMemo(() => getRepo?.(), [getRepo]);
  const [failures, setFailures] = useState(0);
  const [writeFailed, setWriteFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [coreHabits, setCoreHabits] = useState<CoreHabit[]>([]);
  const [coreLogs, setCoreLogs] = useState<CoreHabitLog[]>([]);
  useEffect(() => {
    if (!repo) {
      setCoreHabits([]);
      setCoreLogs([]);
      return;
    }
    let active = true;
    Promise.all([
      repo.list('habit', habitSchema),
      repo.list('habit_log', habitLogSchema),
    ]).then(([habits, logs]) => {
      if (!active) return;
      setCoreHabits(habits.sort((a, b) => a.order - b.order));
      setCoreLogs(logs);
      setLoading(false);
      setLoadFailed(false);
    }).catch(() => {
      if (!active || repo.signal.aborted) return;
      setLoadFailed(true);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [repo, getRepo, revision.habit, revision.habit_log, failures]);

  const habits = useMemo(
    () => coreHabits.map((h) => toUiHabit(h, coreLogs)),
    [coreHabits, coreLogs],
  );

  // A write must run once per action, outside React state updaters.
  const writes = useRef(Promise.resolve());
  const enqueue = useCallback((write: () => Promise<unknown>) => {
    writes.current = writes.current.then(write).then(
      () => setWriteFailed(false),
      () => {
        setWriteFailed(true);
        setFailures(count => count + 1);
      },
    );
  }, []);

  const recordHabit = useCallback(
    (id: string, date: string, action: RecordAction) => {
      const now = new Date().toISOString();
      const localDate = civil(new Date(date));
      if (!repo) return;
      const targetHabit = coreHabits.find(h => h.id === id);
      const entries = coreLogs.filter(l => l.habitId === id && l.date === localDate);
      if (typeof action === 'object' && 'editLeaf' in action) {
        const source = entries.find(l => dailyLeaf(l) === 'full') ?? entries.find(dailyLeaf);
        if (!source) return;
        const patch = action.editLeaf;
        if (patch && (!validLeafDate(patch.date, civil()) || (patch.date !== localDate &&
          coreLogs.some(l => l.habitId === id && l.date === patch.date && dailyLeaf(l))))) return;
        const history = { id, logs: coreLogs };
        const result = patch ? updateHabitLeaf(history, source.id, patch) : deleteHabitLeaf(history, source.id);
        const before = new Set(coreLogs);
        const changed = result.filter(l => !before.has(l)).map(l => ({ ...l, updatedAt: now }));
        const ids = new Set(changed.map(l => l.id));
        const nextAllLogs = [...coreLogs.filter(l => !ids.has(l.id)), ...changed];
        const reconciled = reconcileHabitAfterLogChange(
          targetHabit,
          nextAllLogs.filter(l => l.habitId === id),
          now,
        );
        setCoreLogs(nextAllLogs);
        if (reconciled) {
          setCoreHabits(prev => prev.map(h => h.id === id ? reconciled : h));
        }
        enqueue(async () => {
          for (const log of changed.sort((a, b) => b.positiveCount - a.positiveCount)) {
            await repo.put('habit_log', habitLogSchema, log, { updatedAt: now });
          }
          if (reconciled) {
            await repo.put('habit', habitSchema, reconciled, { updatedAt: now });
          }
        });
        return;
      }
      const isLeafObject = typeof action === 'object' && 'leaf' in action;
      const positive = action === 'pos' || action === 'minimal' || isLeafObject;
      const targetLeaf = isLeafObject ? action.leaf : action === 'minimal' ? 'minimal' : 'full';
      const targetSlotId = isLeafObject ? action.slotId : undefined;
      const existingLeaf = entries.find(dailyLeaf);
      if (
        positive &&
        existingLeaf &&
        dailyLeaf(existingLeaf) === targetLeaf &&
        (!isLeafObject || action.note === undefined || action.note === existingLeaf.note) &&
        (!targetSlotId || existingLeaf.slotId === targetSlotId)
      ) {
        return;
      }
      const existing = (positive ? existingLeaf : undefined)
        ?? entries.find(l => action === 'undoNegative' ? l.negativeCount : l.positiveCount)
        ?? entries[0];
      const candidate = buildLogId(id, localDate);
      const newId = candidate.length > 128 || coreLogs.some(l => l.id === candidate) ? crypto.randomUUID() : candidate;
      const nextLog: CoreHabitLog = {
        ...(existing ?? { positiveCount: 0, negativeCount: 0, id: newId }),
        habitId: id, date: localDate, updatedAt: now,
      };
      if (positive) {
        nextLog.positiveCount = Math.max(1, nextLog.positiveCount);
        nextLog.leafType = targetLeaf;
        if (isLeafObject && action.note !== undefined) nextLog.note = action.note;
        if (isLeafObject && action.pendingReview !== undefined) nextLog.pendingReview = action.pendingReview;
        if (targetSlotId) nextLog.slotId = targetSlotId;
      } else if (action === 'neg') nextLog.negativeCount++;
      else if (action === 'undoNegative') nextLog.negativeCount = Math.max(0, nextLog.negativeCount - 1);
      else if (action === 'undo') {
        nextLog.positiveCount = Math.max(0, nextLog.positiveCount - 1);
        if (!nextLog.positiveCount) {
          delete nextLog.leafType;
          delete nextLog.slotId;
          delete nextLog.note;
          delete nextLog.pendingReview;
        }
      } else if (typeof action === 'object' && 'friction' in action) {
        nextLog.frictionNote = action.friction;
      }
      const nextAllLogs = [...coreLogs.filter(l => l.id !== nextLog.id), nextLog];
      const reconciled = positive
        ? reconcileHabitAfterLogChange(
          targetHabit,
          nextAllLogs.filter(l => l.habitId === id),
          now,
        )
        : null;
      setCoreLogs(nextAllLogs);
      if (reconciled) {
        setCoreHabits(prev => prev.map(h => h.id === id ? reconciled : h));
      }
      enqueue(async () => {
        await repo.put('habit_log', habitLogSchema, nextLog, { updatedAt: now });
        if (reconciled) {
          await repo.put('habit', habitSchema, reconciled, { updatedAt: now });
        }
      });
    },
    [repo, enqueue, coreLogs, coreHabits],
  );

  const handleLogPositive = useCallback(
    (id: string, action: RecordAction = 'pos') => recordHabit(id, dayKey(), action),
    [recordHabit],
  );
  const handleLogNegative = useCallback(
    (id: string) => recordHabit(id, dayKey(), 'neg'),
    [recordHabit],
  );

  const handleAddHabit = useCallback(
    (data: HabitDraft) => {
      const now = new Date().toISOString();
      if (!repo) return;
      const next = buildNewCoreHabit(data, coreHabits.length, now);
      setCoreHabits((prev) => [...prev, next]);
      enqueue(() => repo.put('habit', habitSchema, next, { updatedAt: now }));
      return next.id;
    },
    [coreHabits.length, repo, enqueue],
  );

  const handleUpdateHabit = useCallback(
    (id: string, patch: Partial<Omit<Habit, 'id'>>) => {
      const now = new Date().toISOString();
      const item = coreHabits.find(h => h.id === id);
      if (!item || !repo) return;
      const next = mergeHabitPatch(item, patch, now);
      setCoreHabits(prev => prev.map(h => h.id === id ? next : h));
      enqueue(() => repo.put('habit', habitSchema, next, { updatedAt: now }));
    },
    [coreHabits, repo, enqueue],
  );

  const handleDeleteHabit = useCallback(
    (id: string) => {
      if (!repo) return;
      setCoreHabits((prev) => prev.filter((h) => h.id !== id));
      enqueue(() => repo.softDelete('habit', habitSchema, id));
    },
    [repo, enqueue],
  );

  return {
    writeFailed,
    loadFailed,
    loading,
    habits,
    recordHabit,
    handleLogPositive,
    handleLogNegative,
    handleAddHabit,
    handleUpdateHabit,
    handleDeleteHabit,
  };
}
