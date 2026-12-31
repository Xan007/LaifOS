import { useState } from 'react';
import { plans, pending } from './mocks/plans';
import type { TodoItem } from '@laifos/core';
import type { Plan } from './model';
import type { PlansTabId } from './PlansHeader';
import { PlansView } from './PlansView';

let notes: Plan[] = plans;
let tasks: TodoItem[] = pending;

export function useLabPlans() {
  const [list, set] = useState(notes);
  const [items, setItems] = useState(tasks);
  function update(next: TodoItem[]) {
    tasks = next;
    setItems(next);
  }
  const save = (p: Plan) => {
    notes = list.some((a) => a.id === p.id) ? list.map((a) => (a.id === p.id ? p : a)) : [p, ...list];
    set(notes);
  };
  const remove = (id: string) => {
    notes = list.filter((a) => a.id !== id);
    set(notes);
  };
  const writeTodo = (item: TodoItem) => {
    const others = tasks.filter((t) => t.id !== item.id);
    update(item.deletedAt ? others : [item, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  };
  return { list, items, save, remove, writeTodo };
}

export function LabPlansView({
  state,
  courses,
  subView,
  onSubViewChange,
  selectedPlanId,
  onSelectPlan,
  createRequestKey,
}: {
  state?: ReturnType<typeof useLabPlans>;
  courses?: readonly string[];
  subView?: PlansTabId;
  onSubViewChange?: (next: PlansTabId) => void;
  selectedPlanId?: string;
  onSelectPlan?: (id: string | undefined) => void;
  createRequestKey?: number;
} = {}) {
  const fallback = useLabPlans();
  const active = state ?? fallback;
  return (
    <PlansView
      list={active.list}
      save={active.save}
      remove={active.remove}
      subView={subView}
      onSubViewChange={onSubViewChange}
      selectedPlanId={selectedPlanId}
      onSelectPlan={onSelectPlan}
      createRequestKey={createRequestKey}
      tasks={{ list: active.items, write: active.writeTodo }}
      courses={courses}
    />
  );
}
