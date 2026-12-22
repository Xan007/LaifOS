import type { EntityProfile, EntityState } from '@laifos/entities';
export type Layer = HTMLCanvasElement;
export type Base = {
  image: Layer;
  x: number;
  y: number;
  angle: number;
  zoom: number;
};
export type Art = { base?: Base; body?: Layer; ink: Layer; linked: boolean };
export type Frame = { past: Art[]; art: Art; future: Art[] };
export type Sequence = { frames: Frame[]; fps: number; loop: boolean };
export type Book = Partial<Record<EntityState, Sequence>>;
export type Tool = 'brush' | 'erase' | 'cut' | 'move' | 'bucket' | 'sample' | 'oval' | 'line' | 'transform';
export const labels: Record<EntityState, string> = {
  idle: 'Reposo',
  walk: 'Caminar',
  happy: 'Feliz',
  celebrate: 'Celebrar',
  focus: 'Enfocado',
  sleep: 'Dormir',
  dragged: 'Arrastrado',
  comfort: 'Apoyo',
  wave: 'Saludar',
  curious: 'Curioso',
  sit: 'Sentarse',
  peek: 'Asomarse',
  annoyed: 'Travieso / Enojado',
};
export const starterLines = ['¿Me lanzas un poquito?', 'Este rincón me gusta.'];
export function fresh(): EntityProfile {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: 'Sin nombre',
    scale: 'md',
    active: true,
    movementMode: 'wander',
    autonomyLevel: 'balanced',
    respectDespejar: true,
    createdAt: now,
    updatedAt: now,
    clips: {},
    dialogues: [
      { trigger: 'app:unlocked', lines: ['Hola, ¿qué tal?'] },
      { trigger: 'touch', lines: ['Qué gustito…'] },
      { trigger: 'ambient', lines: starterLines },
      { trigger: 'poke', lines: ['¿Qué pasa?'] },
      { trigger: 'annoyed', lines: ['¡Que tengo cosquillas!'] },
      { trigger: 'plan:step_done', lines: ['Ese ya quedó.'] },
      { trigger: 'habit:positive', lines: ['Ya lo anoté.'] },
    ],
  };
}
