import { z } from 'zod';
import { EntityProfile, EntityState, EntityTrigger } from '@laifos/entities';
import { byId, empty, flag, id, store, text, tool } from '../base.ts';
import { drawing } from '../drawing.ts';

const db = store('entity', EntityProfile);
const fields = EntityProfile.pick({
  name: true,
  active: true,
  movementMode: true,
  scale: true,
  autonomyLevel: true,
  respectDespejar: true,
  dialogues: true,
}).partial();
const index = z.number().int().min(0).max(62);
const target = { id, state: EntityState, index: index.optional() };

export const entityTools = [
  tool('entity', 'list_entities', 'Consultar entidades', 'read', empty, async (_, c) =>
    (await db.list(c)).map(({ id, name, active, scale, movementMode }) => ({
      id,
      name,
      active,
      scale,
      movementMode,
    })),
  ),
  tool(
    'entity',
    'get_entity',
    'Leer perfil completo, estados y frases de una entidad',
    'read',
    byId,
    ({ id }, c) => db.get(c, id),
  ),
  tool(
    'entity',
    'update_entity_profile',
    'Editar perfil de entidad: name, active, scale (sm/md/lg), movementMode (wander/perch/stationary), autonomyLevel (quiet/balanced/lively), respectDespejar, dialogues o unhide',
    'write',
    fields.extend({ id, unhide: flag.optional() }),
    async ({ id, unhide, ...a }, c) => {
      const prev = await db.get(c, id);
      return db.save(c, { ...prev, ...a, ...(unhide ? { hiddenUntil: undefined } : {}) }, prev);
    },
  ),
  tool(
    'entity',
    'manage_entity_dialogues',
    'Gestionar frases de una entidad por ocasión (trigger: app:unlocked, habit:positive, plan:step_done, plan:completed, journal:saved, touch, poke, ambient, annoyed). Operaciones: set (reemplazar ese trigger), append (agregar sin borrar), remove (quitar frases exactas), clear (vaciar trigger)',
    'write',
    z.object({
      id,
      trigger: EntityTrigger,
      operation: z.enum(['set', 'append', 'remove', 'clear']),
      lines: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
    }),
    async ({ id, trigger, operation, lines = [] }, c) => {
      const prev = await db.get(c, id);
      if (operation !== 'clear' && !lines.length) throw Error();
      const existing = prev.dialogues.find((d) => d.trigger === trigger)?.lines ?? [];
      let nextLines: string[];
      if (operation === 'set') {
        nextLines = lines.slice(0, 12);
      } else if (operation === 'append') {
        nextLines = Array.from(new Set([...existing, ...lines]));
        if (nextLines.length > 12) throw Error();
      } else if (operation === 'remove') {
        const drop = new Set(lines.map((l) => l.trim().toLowerCase()));
        nextLines = existing.filter((l) => !drop.has(l.trim().toLowerCase()));
      } else {
        nextLines = [];
      }
      const others = prev.dialogues.filter((d) => d.trigger !== trigger);
      const dialogues = nextLines.length > 0 ? [...others, { trigger, lines: nextLines }] : others;
      await db.save(c, { ...prev, dialogues }, prev);
      return { id, trigger };
    },
  ),
  tool('entity', 'delete_entity', 'Eliminar entidad', 'destructive', byId, db.del),
  tool(
    'entity',
    'create_entity',
    'Crear entidad con perfil, frases y dibujo en 0..256. Usa kind:"path" con SVG "d" (curvas C/Q), mirrorX:true para simetría (orejas, ojos, patitas), color mate y strokeWidth 4..6; centra en x=128 y apoya patas en y=224..236',
    'write',
    fields.extend({ ...drawing(256).shape, name: text }),
    async (a, c) => {
      const p = EntityProfile.parse(await c.ui('createEntity', a));
      return db.save(c, p);
    },
  ),
  tool(
    'entity',
    'manage_entity_animation',
    'Gestionar fotogramas y estados (idle, walk, happy, celebrate, focus, sleep, dragged, comfort, wave, curious, sit, peek, annoyed). Operaciones: add, duplicate, move, delete, copy_from, delete_state, settings',
    'write',
    z.object({
      ...target,
      ...drawing(256).shape,
      layer: z.enum(['body', 'expression']).optional(),
      operation: z
        .enum(['add', 'duplicate', 'move', 'delete', 'copy_from', 'delete_state', 'settings'])
        .optional(),
      fromState: EntityState.optional(),
      fromIndex: index.optional(),
      to: index.optional(),
      fps: z.number().int().min(1).max(16).optional(),
      loop: flag.optional(),
    }),
    async (a, c) => {
      const prev = await db.get(c, a.id);
      return db.save(c, await c.ui('manage_entity_animation', { ...a, profile: prev }), prev);
    },
  ),
  tool(
    'entity',
    'draw_entity_frame',
    'Dibujar fotograma en 0..256 (si el índice no existe lo crea). Prefiere kind:"path" (SVG "d" con curvas C/Q), mirrorX:true para simetría, opacity para rubor/sombras, body para relleno y expression para cara/detalles',
    'write',
    z.object({
      ...target,
      ...drawing(256).shape,
      layer: z.enum(['body', 'expression']).optional(),
      fps: z.number().int().min(1).max(16).optional(),
      loop: flag.optional(),
    }),
    async (a, c) => {
      const prev = await db.get(c, a.id);
      return db.save(c, await c.ui('draw_entity_frame', { ...a, profile: prev }), prev);
    },
  ),
  tool(
    'entity',
    'control_live_entity',
    'Animar entidad activa en pantalla',
    'write',
    z.object({
      id,
      action: z.enum(['speak', 'jump', 'celebrate', 'left', 'right', 'sleep']),
      text: z.string().max(120).optional(),
    }),
    (a, c) => c.ui('live', a),
  ),
];
