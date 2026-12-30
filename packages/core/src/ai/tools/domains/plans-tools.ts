import { z } from 'zod';
import { planSchema, todoItemSchema, type Plan } from '../../../schemas/index.ts';
import { byId, crud, empty, flag, id, media, need, now, store, text, tool, uuid } from '../base.ts';
import { drawing } from '../drawing.ts';
const plans = store('plan', planSchema),
  todos = store('todo_item', todoItemSchema);
const fields = planSchema
  .pick({
    title: true,
    cadence: true,
    colorHue: true,
    colorTint: true,
    followTheme: true,
    tapBehavior: true,
    counted: true,
  })
  .partial();
const step = z.object({ text, when: z.string().optional(), substeps: z.array(text).optional() });
const stages = z.array(z.object({ title: text, steps: z.array(step) }));
function create(title: string, initial: z.infer<typeof stages> = [{ title: 'Pasos', steps: [] }]) {
  return {
    id: uuid(),
    title,
    createdAt: now(),
    cadence: 'once',
    colorHue: 150,
    tapBehavior: 'open-canvas',
    stages: initial.map((s) => ({
      ...s,
      id: uuid(),
      steps: s.steps.map((t) => ({
        ...t,
        id: uuid(),
        done: false,
        substeps: t.substeps?.map((text) => ({ id: uuid(), text, done: false })),
      })),
    })),
  };
}
function target(p: Plan, key: string) {
  return need(
    p.stages.flatMap((s) => s.steps.flatMap((t) => [t, ...(t.substeps ?? [])])).find((t) => t.id === key),
  );
}
const location = { id, stepId: id.optional() };
export const planTools = [
  ...crud(
    'todo_item',
    todoItemSchema,
    'todo',
    'todos',
    'pendiente',
    todoItemSchema.pick({ text: true, note: true, bucket: true }),
    { done: false },
  ),
  tool('todo', 'toggle_todo', 'Marcar o desmarcar pendiente', 'write', byId, async ({ id }, c) => {
    const p = await todos.get(c, id);
    return todos.save(c, { ...p, done: !p.done, completedAt: p.done ? null : now() }, p);
  }),
  tool(
    'todo',
    'clear_completed_todos',
    'Eliminar todos los pendientes completados',
    'destructive',
    empty,
    async (_, c) => {
      for (const p of await todos.list(c)) if (p.done) await todos.save(c, p, p, true);
    },
  ),
  tool(
    'todo',
    'convert_todo_to_plan',
    'Convertir pendiente en plan y quitar el original',
    'destructive',
    byId,
    async ({ id }, c) => {
      const p = await todos.get(c, id);
      const result = await plans.save(
        c,
        create(p.text, p.note ? [{ title: 'Pasos', steps: [{ text: p.note }] }] : undefined),
      );
      await todos.save(c, p, p, true);
      return result;
    },
  ),
  tool('plan', 'list_plans', 'Consultar planes', 'read', empty, async (_, c) =>
    (await plans.list(c)).map(({ id, title, cadence }) => ({ id, title, cadence })),
  ),
  tool('plan', 'get_plan', 'Leer plan y pasos', 'read', byId, async ({ id }, c) =>
    JSON.parse(
      JSON.stringify(await plans.get(c, id), (key, v) =>
        ['fill', 'defaultFill', 'keepsake'].includes(key) ? undefined : v,
      ),
    ),
  ),
  tool(
    'plan',
    'create_plan',
    'Crear plan',
    'write',
    fields.extend({ title: text, stages: stages.optional() }),
    async ({ stages, ...a }, c) => {
      const p = { ...create(a.title, stages), ...a };
      await plans.save(c, p);
      return { id: p.id, stages: p.stages };
    },
  ),
  tool('plan', 'update_plan', 'Editar plan', 'write', fields.extend({ id }), ({ id, ...a }, c) =>
    plans.update(c, id, a),
  ),
  tool('plan', 'delete_plan', 'Eliminar plan', 'destructive', byId, plans.del),
  tool(
    'plan',
    'manage_plan_steps',
    'Editar pasos. Usa parentId para añadir, targetId para editar o mover e index desde cero',
    'write',
    z.object({
      id,
      kind: z.enum(['stage', 'step', 'substep']),
      operation: z.enum(['add', 'edit', 'move', 'delete']),
      parentId: id.optional(),
      targetId: id.optional(),
      index: z.number().int().nonnegative().optional(),
      text: text.optional(),
      done: flag.optional(),
    }),
    async (a, c) => {
      const old = await plans.get(c, a.id),
        p = structuredClone(old);
      const stage = p.stages.find((s) => s.id === a.parentId) || (!a.parentId ? p.stages[0] : undefined);
      const parent = p.stages.flatMap((s) => s.steps).find((s) => s.id === a.parentId);
      const list: {
        id: string;
        text?: string;
        title?: string;
        done?: boolean;
        fill?: unknown;
        steps?: unknown[];
      }[] =
        a.kind === 'stage' ? p.stages : a.kind === 'step' ? need(stage).steps : (need(parent).substeps ??= []);
      const item =
        a.operation === 'add'
          ? {
              id: uuid(),
              ...(a.kind === 'stage'
                ? { steps: [], title: need(a.text) }
                : { text: need(a.text), done: false }),
            }
          : need(list.find((t) => t.id === a.targetId));
      if (a.operation === 'delete' || a.operation === 'move') list.splice(list.indexOf(item), 1);
      if (a.operation === 'add' || a.operation === 'move') list.splice(a.index ?? list.length, 0, item);
      if (a.text) item[a.kind === 'stage' ? 'title' : 'text'] = a.text;
      if (a.done !== undefined) {
        item.done = a.done;
        if (!a.done) item.fill = undefined;
      }
      await plans.save(c, p, old);
      return { id: p.id, targetId: item.id };
    },
  ),
  tool('plan', 'reset_daily_plan', 'Reiniciar plan diario', 'destructive', byId, async ({ id }, c) => {
    const old = await plans.get(c, id),
      p = structuredClone(old);
    if (p.cadence !== 'daily') throw Error();
    for (const s of p.stages)
      for (const t of s.steps)
        for (const x of [t, ...(t.substeps ?? [])]) {
          x.done = false;
          x.fill = undefined;
        }
    return plans.save(c, p, old);
  }),
  tool(
    'plan',
    'open_plan_focus',
    'Enfocarme en un paso',
    'write',
    z.object({ ...location, stepId: id }),
    (a, c) => c.ui('focus', a),
  ),
  ...['draw_plan_step_canvas', 'set_plan_step_media'].map((name) =>
    tool(
      'plan',
      name,
      name.startsWith('draw')
        ? 'Dibujar en un paso. id es el plan, stepId es el paso. Sin stepId cambia el relleno por defecto. Centro (50,50), coordenadas 0..100, colores hex'
        : 'Asignar mediaId al paso o al relleno por defecto',
      'write',
      (name.startsWith('draw') ? drawing(100) : z.object({})).extend({ ...location, mediaId: id.optional() }),
      async (a, c) => {
        const old = await plans.get(c, a.id),
          p = structuredClone(old);
        if (name.startsWith('draw')) {
          const commands = drawing(100).parse(a);
          if (!commands.background && !commands.clear && !commands.shapes?.length && !commands.strokes?.length)
            throw Error();
        }
        const step = a.stepId ? target(p, a.stepId) : undefined;
        const fill = name.startsWith('draw')
          ? {
              drawing: z
                .string()
                .parse(
                  await c.ui('draw', { ...a, previous: step ? step.fill?.drawing : p.defaultFill?.drawing }),
                ),
            }
          : { gif: media(c, need(a.mediaId)) };
        if (step) {
          step.fill = fill;
          step.done = true;
        } else p.defaultFill = fill;
        return plans.save(c, p, old);
      },
    ),
  ),
];
