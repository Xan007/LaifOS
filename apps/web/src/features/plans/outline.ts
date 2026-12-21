import { quick, type Art, type Plan } from './model';

export type Row = {
  id: string;
  label: string;
  kind: 'stage' | 'step' | 'sub';
  parent?: string;
  art?: Art;
  when?: string;
  done?: boolean;
};
export type Placement = 'before' | 'after' | 'inside';

export function outline(plan: Plan): Row[] {
  const rows: Row[] = [];
  for (const stage of plan.stages) {
    rows.push({ id: stage.id, kind: 'stage', label: stage.title });
    for (const step of stage.steps) {
      rows.push({
        id: step.id,
        kind: 'step',
        label: step.label,
        when: step.when,
        parent: stage.id,
        art: step.art,
      });
      for (const child of step.substeps ?? []) rows.push({ ...child, kind: 'sub', parent: step.id });
    }
  }
  return rows;
}

export function rebuild(plan: Plan, rows: Row[]): Plan {
  const children = new Map<string | undefined, Row[]>();
  for (const row of rows) {
    if (!children.has(row.parent)) children.set(row.parent, []);
    children.get(row.parent)!.push(row);
  }
  return {
    ...plan,
    stages: (children.get(undefined) ?? []).map((group) => ({
      id: group.id,
      title: group.label,
      steps: (children.get(group.id) ?? []).map((item) => ({
        id: item.id,
        label: item.label,
        when: item.when,
        art: item.done === false ? undefined : (item.art ?? (item.done ? quick(plan) : undefined)),
        substeps: (children.get(item.id) ?? []).map((child) => ({
          id: child.id,
          label: child.label,
          done: child.done ?? !!child.art,
          art: child.art,
        })),
      })),
    })),
  };
}

function end(rows: Row[], row: Row) {
  let i = rows.indexOf(row) + 1;
  if (row.kind === 'stage') while (i < rows.length && rows[i].kind !== 'stage') i++;
  if (row.kind === 'step') while (i < rows.length && rows[i].kind === 'sub') i++;
  return i;
}

export function remove(rows: Row[], row: Row) {
  const start = rows.indexOf(row);
  return rows.toSpliced(start, end(rows, row) - start);
}

export function move(rows: Row[], row: Row, target: Row, placement: Placement) {
  const block = rows.slice(rows.indexOf(row), end(rows, row));
  if (block.includes(target)) return rows;
  const rest = remove(rows, row);
  const inside = placement === 'inside';
  const kind: Row['kind'] = inside ? (target.kind === 'stage' ? 'step' : 'sub') : target.kind;
  if ((kind === 'stage') !== (row.kind === 'stage') || (inside && target.kind === 'sub')) return rows;
  const parent = inside ? target.id : target.parent;
  const index = placement === 'before' ? rest.indexOf(target) : end(rest, target);
  // The outline has a single level of substeps. Keep descendants adjacent on demotion.
  const moved = block.map((item, i) =>
    i === 0 ? { ...item, kind, parent } : kind === 'sub' ? { ...item, parent } : item,
  );
  return rest.toSpliced(index, 0, ...moved);
}
