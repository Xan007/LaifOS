import { z } from 'zod';
import {
  boundaryCategorySchema,
  boundarySchema,
  phraseSchema,
  planSchema,
  todoItemSchema,
} from '../../../schemas/index.ts';
import { crud, empty, flag, tool, store } from '../base.ts';
import { habits } from './habits-tools.ts';
const common = { text: z.string().min(1).max(320), active: flag.optional() };
export const anchorTools = [
  ...crud('phrase', phraseSchema, 'phrase', 'phrases', 'frase', z.object(common), { active: true }),
  ...crud(
    'boundary',
    boundarySchema,
    'boundary',
    'boundaries',
    'límite',
    z.object({ ...common, category: boundaryCategorySchema, order: z.number().int().nonnegative().optional() }),
    { active: true, order: 0 },
  ),
  tool('today', 'get_today_overview', 'Consultar Hoy', 'read', empty, async (_, c) => ({
    phrase: await c.ui('phrase', {}),
    boundaries: (await store('boundary', boundarySchema).list(c)).filter((b) => b.active),
    habits: (await habits(c)).filter((h) => h.pinnedToToday && !h.paused),
    todos: (await store('todo_item', todoItemSchema).list(c)).filter((t) => t.bucket === 'today' && !t.done),
    plans: (await store('plan', planSchema).list(c))
      .filter((p) => p.cadence === 'daily' && p.stages.some((s) => s.steps.some((t) => !t.done)))
      .map(({ id, title }) => ({ id, title })),
  })),
];
