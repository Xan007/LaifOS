import { z } from 'zod';
import { habitSchema, habitLogSchema, habitRootSchema, habitTypeSchema } from '../../../schemas/index.ts';
import { crud, empty, flag, id, now, store, text, today, tool } from '../base.ts';
import type { LaifosAgentContext } from '../types.ts';
const db = store('habit', habitSchema),
  logs = store('habit_log', habitLogSchema);
export async function habits(c: LaifosAgentContext) {
  const all = await logs.list(c);
  return (await db.list(c)).map((h) => {
    const recent = all.filter((l) => l.habitId === h.id).sort((a, b) => b.date.localeCompare(a.date));
    return { ...h, today: recent.find((l) => l.date === today()) ?? null, recent: recent.slice(0, 7) };
  });
}
export const habitTools = [
  ...crud(
    'habit',
    habitSchema,
    'habit',
    'habits',
    'hábito',
    z.object({
      name: text,
      type: habitTypeSchema.optional(),
      positiveLabel: text.optional(),
      negativeLabel: text.optional(),
      whyWant: habitSchema.shape.whyWant,
      whyAvoid: habitSchema.shape.whyAvoid,
      paused: flag.optional(),
      pinnedToToday: flag.optional(),
      schedule: habitSchema.shape.schedule.optional(),
      daysOfWeek: habitSchema.shape.daysOfWeek,
      reminderTime: z.string().optional(),
    }),
    { type: 'positive', paused: false, pinnedToToday: true, schedule: 'free', order: 0 },
  ).slice(1),
  tool('habit', 'list_habits', 'Consultar hábitos y registros recientes', 'read', empty, (_, c) => habits(c)),
  tool(
    'habit',
    'log_habit',
    'Registrar hábito (hoja completa, mínima o nota de fricción)',
    'write',
    z.object({
      id,
      date: z.string().date().optional(),
      mark: z.enum(['positive', 'negative']),
      leafType: z.enum(['full', 'minimal']).optional(),
      frictionNote: z.string().max(1000).optional(),
    }),
    async ({ id: habitId, date = today(), mark, leafType, frictionNote }, c) => {
      await db.get(c, habitId);
      const key = 'hlog-' + habitId + '-' + date;
      // A moved leaf may retain its original id. Resolve by civil date first.
      const entries = await logs.list(c);
      const matches = entries.filter(l => l.habitId === habitId && l.date === date);
      const prev = matches.find(l => l.positiveCount > 0) ?? matches[0];
      const newId = key.length > 128 || entries.some(l => l.id === key) ? crypto.randomUUID() : key;
      const log = prev
        ? { ...prev }
        : { id: newId, habitId, date, positiveCount: 0, negativeCount: 0, updatedAt: now() };
      if (mark === 'positive') {
        log.positiveCount++;
        if (leafType) log.leafType = leafType;
      } else {
        log.negativeCount++;
      }
      if (frictionNote !== undefined) log.frictionNote = frictionNote;
      return logs.save(c, log, prev ?? undefined);
    },
  ),
  tool(
    'habit',
    'add_habit_root',
    'Añadir una raíz de fricción o experimento a un hábito',
    'write',
    z.object({
      habitId: id,
      kind: z.enum(['friction', 'experiment']),
      text: z.string().trim().min(1).max(1000),
      parentId: id.optional(),
      status: habitRootSchema.shape.status.optional(),
    }),
    async ({ habitId, kind, text: rootText, parentId, status = 'active' }, c) => {
      const prev = await db.get(c, habitId);
      const existing = prev.roots ?? [];
      if (parentId && !existing.some((r) => r.id === parentId)) {
        throw new Error('No se encontró la raíz padre.');
      }
      const root = habitRootSchema.parse({
        id: 'root-' + crypto.randomUUID(),
        kind,
        text: rootText,
        status,
        ...(parentId ? { parentId } : {}),
        createdAt: now(),
      });
      return db.save(c, { ...prev, roots: [...existing, root], updatedAt: now() }, prev);
    },
  ),
  tool(
    'habit',
    'update_habit_root',
    'Actualizar el texto o estado de una raíz de hábito',
    'write',
    z.object({
      habitId: id,
      rootId: id,
      text: z.string().trim().min(1).max(1000).optional(),
      status: habitRootSchema.shape.status.optional(),
      kind: z.enum(['friction', 'experiment']).optional(),
    }),
    async ({ habitId, rootId, text: rootText, status, kind }, c) => {
      const prev = await db.get(c, habitId);
      const existing = prev.roots ?? [];
      if (!existing.some((r) => r.id === rootId)) {
        throw new Error('No se encontró la raíz.');
      }
      const roots = existing.map((r) =>
        r.id === rootId
          ? habitRootSchema.parse({
              ...r,
              ...(rootText !== undefined ? { text: rootText } : {}),
              ...(status !== undefined ? { status } : {}),
              ...(kind !== undefined ? { kind } : {}),
            })
          : r,
      );
      return db.save(c, { ...prev, roots, updatedAt: now() }, prev);
    },
  ),
  tool(
    'habit',
    'delete_habit_root',
    'Eliminar una raíz de fricción o experimento de un hábito',
    'destructive',
    z.object({ habitId: id, rootId: id }),
    async ({ habitId, rootId }, c) => {
      const prev = await db.get(c, habitId);
      const existing = prev.roots ?? [];
      if (!existing.some((r) => r.id === rootId)) {
        throw new Error('No se encontró la raíz.');
      }
      const roots = existing.filter((r) => r.id !== rootId);
      return db.save(c, { ...prev, roots, updatedAt: now() }, prev);
    },
  ),
];
