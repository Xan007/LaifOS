import { z } from 'zod';
import { EntityState, EntityTrigger, type EntityProfile } from '../schemas.ts';
import { DoodleFrame, pencil } from './doodle-strokes.ts';
import { trazos } from './trazos.ts';
import { mote } from './mote.ts';

export const starterStates = ['idle', 'walk', 'happy', 'sleep'] as const satisfies readonly EntityState[];
export type StarterState = (typeof starterStates)[number];
export const starters = { trazos: 'Trazos', mote: 'Mote' };
export type Starter = keyof typeof starters;
const lines: Record<Starter, Record<EntityTrigger, string[]>> = {
  trazos: {
    'app:unlocked': ['Hola, aquí ando', '¿Cómo va hoy?'],
    'habit:positive': ['Buena esa', 'Una hoja más'],
    'plan:step_done': ['Uno menos', 'Listo ese paso'],
    'plan:completed': ['¡Plan listo!', 'Plan cerrado'],
    'journal:saved': ['Ya quedó escrito', 'Página guardada'],
    touch: ['Ey, cosquillas', '¡Otra vez!'],
    poke: ['¿Qué pasó?', '¿Era por mí?'],
    annoyed: ['Oye, ya pues', 'Me mareas'],
    ambient: ['¿Saltamos por allá?', '¿Qué hay arriba?'],
  },
  mote: {
    'app:unlocked': ['Qué bueno verte', 'Aquí estoy'],
    'habit:positive': ['Ya está anotado', 'Ahí quedó'],
    'plan:step_done': ['Ese ya está', 'Ese quedó listo'],
    'plan:completed': ['Ya quedó todo', 'Mmm, listo'],
    'journal:saved': ['Quedó guardado', 'Aquí queda'],
    touch: ['Qué calma', 'Qué suave'],
    poke: ['¿Me hablas?', 'Te escucho'],
    annoyed: ['Eh, suave', 'Me despeinas'],
    ambient: ['Estoy a gusto', 'Aquí se está bien'],
  },
};
export function starterDraft(key: Starter, id: string, now: string): EntityProfile {
  return {
    id,
    name: starters[key],
    createdAt: now,
    updatedAt: now,
    active: true,
    movementMode: 'wander',
    scale: 'md',
    elasticity: key === 'mote' ? 'soft' : 'light',
    autonomyLevel: key === 'mote' ? 'quiet' : 'balanced',
    respectDespejar: true,
    clips: {},
    dialogues: EntityTrigger.options.map((trigger) => ({ trigger, lines: [...lines[key][trigger]] })),
  };
}

export const StarterProject = z
  .record(
    z.enum(starterStates),
    z.object({
      fps: z.number().int().min(5).max(7),
      loop: z.literal(true),
      frames: z.array(DoodleFrame).min(3).max(4),
    }),
  )
  .refine((book) => starterStates.every((s) => book[s]));

export function starterSequence(key: Starter, state: StarterState) {
  const frames = Array.from({ length: 4 }, (_, i) => {
    const p = pencil((key === 'mote' ? 9001 : 121) + starterStates.indexOf(state) * 991 + i * 173);
    (key === 'mote' ? mote : trazos)(p, state, i);

    return { body: p.body, ink: p.ink };
  });
  return { frames, loop: true, fps: ['walk', 'happy'].includes(state) ? 6 : 5 };
}
