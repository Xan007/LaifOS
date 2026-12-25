import { useCallback, useEffect, useRef, useState } from 'react';
import {
  planSchema,
  todoItemSchema,
  type Plan,
  type TodoItem,
} from '@laifos/core';
import { useVault } from '../VaultContext';

export function useVaultPlans(enabled = true) {
  const { agentRevision,status, getRepo } = useVault();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return;
    if (status !== 'unlocked') {
      setPlans([]);
      setTodos([]);
      return;
    }
    let active = true;
    const repo = getRepo();

    Promise.all([
      repo.list('plan', planSchema),
      repo.list('todo_item', todoItemSchema),
    ]).then(([loadedPlans, loadedTodos]) => {
      if (!active) return;
      setPlans(loadedPlans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      setTodos(loadedTodos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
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
  }, [enabled, getRepo, status, agentRevision.plan, agentRevision.todo_item]);

  const [error, setError] = useState('');
  const writes = useRef(new Map<string, Promise<boolean>>());

  // Serialize changes per record so rapid edits and undo use the latest encrypted version.
  const enqueue = useCallback((id: string, write: () => Promise<unknown>) => {
    const pending = writes.current;
    const result = (pending.get(id) ?? Promise.resolve()).then(write).then(
      () => true,
      () => {
        setError('No se pudo guardar el cambio. Vuelve a intentarlo.');
        return false;
      },
    );
    pending.set(id, result);
    void result.then(() => {
      if (pending.get(id) === result) pending.delete(id);
    });
    return result;
  }, []);

  const savePlan = useCallback(
    async (plan: Plan) => {
      const repo = getRepo();
      const next = { ...plan, updatedAt: new Date().toISOString() };
      const saved = await enqueue(plan.id, () => repo.put('plan', planSchema, next, { updatedAt: next.updatedAt }));
      if (saved) {
        setPlans(prev => prev.some(p => p.id === next.id)
          ? prev.map(p => p.id === next.id ? next : p)
          : [next, ...prev]);
      }
      return saved;
    },
    [getRepo, enqueue],
  );

  const deletePlan = useCallback(
    async (id: string) => {
      const repo = getRepo();
      if (await enqueue(id, () => repo.softDelete('plan', planSchema, id))) {
        setPlans(prev => prev.filter(p => p.id !== id));
      }
    },
    [getRepo, enqueue],
  );

  const writeTodo = useCallback(
    async (item: TodoItem) => {
      const repo = getRepo();
      const saved = await enqueue(item.id, () => repo.put('todo_item', todoItemSchema, item, {
        updatedAt: item.updatedAt,
        deletedAt: item.deletedAt,
      }));
      if (saved) {
        setTodos(prev => {
          const others = prev.filter(t => t.id !== item.id);
          return item.deletedAt ? others : [item, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      }
      return saved;
    },
    [getRepo, enqueue],
  );

  return { plans, todos, loading, loadFailed, savePlan, deletePlan, writeTodo, error };
}
