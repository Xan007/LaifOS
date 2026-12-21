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
    'app:unlocked': ['Hola, aquÃ­ ando', 'Â¿CÃ³mo va hoy?'],
    'habit:positive': ['Buena esa', 'Una hoja mÃ¡s'],
    'plan:step_done': ['Uno menos', 'Listo ese paso'],
    'plan:completed': ['Â¡QuedÃ³!', 'Plan cerrado'],
    'journal:saved': ['Ya quedÃ³ escrito', 'PÃ¡gina guardada'],
    touch: ['Ey, cosquillas', 'Jeje'],
    poke: ['Â¿QuÃ© pasÃ³?', 'Â¿Me llamabas?'],
    annoyed: ['Oye, ya pues', 'Me mareas'],
    ambient: ['Toma agÃ¼ita', 'Sin afÃ¡n'],
  },
  mote: {
    'app:unlocked': ['QuÃ© bueno verte', 'AquÃ­ estoy'],
    'habit:positive': ['Pasito a pasito', 'AhÃ­ va otra hojita'],
    'plan:step_done': ['Ese ya estÃ¡', 'Un pasito mÃ¡s'],
    'plan:completed': ['Ya quedÃ³ todo', 'Mmm, listo'],
    'journal:saved': ['QuedÃ³ guardado', 'AquÃ­ queda'],
    touch: ['QuÃ© calma', 'Mmm'],
    poke: ['Â¿SÃ­?', 'Te escucho'],
    annoyed: ['Eh, suave', 'Me despeinas'],
    ambient: ['Respira tantito', 'A tu ritmo'],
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
