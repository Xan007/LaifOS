import { useState } from 'react';
import { plans, pending } from './mocks/plans';
import type { TodoItem } from '@laifos/core';
import { PlansView } from './PlansView';

let notes = plans;
let tasks = pending;

export function LabPlansView() {
  const [list, set] = useState(notes);
  const [items, setItems] = useState(tasks);
  function update(next: TodoItem[]) {
    tasks = next;
    setItems(next);
  }
  return (
    <PlansView
      list={list}
      save={(p) => {
        notes = list.some((a) => a.id === p.id) ? list.map((a) => (a.id === p.id ? p : a)) : [p, ...list];
        set(notes);
      }}
      remove={(id) => {
        notes = list.filter((a) => a.id !== id);
        set(notes);
      }}
      tasks={{
        list: items,
        write: (item) => {
          const others = tasks.filter(t => t.id !== item.id);
          update(item.deletedAt ? others : [item, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        },
      }}
    />
  );
}
