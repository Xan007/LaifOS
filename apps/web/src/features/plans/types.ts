import type { TodoItem, TodoBucket, Timing } from '@laifos/core';

export type Horizon = TodoBucket | 'all' | 'upcoming' | 'tasks' | 'done';
export type Tasks = {
  list: TodoItem[];
  write: (item: TodoItem) => void | Promise<boolean>;
};

export type Art = {
  ink?: string;
  gif?: string;
  drawing?: string;
  mask?: string;
};
export type Step = {
  id: string;
  label: string;
  art?: Art;
  when?: string;
  substeps?: { id: string; label: string; done: boolean; art?: Art }[];
};
export type Stage = { id: string; title: string; steps: Step[] };
export type Plan = {
  id: string;
  title: string;
  followTheme?: boolean;
  keepsake?: import('@laifos/core').Plan['keepsake'];
  hue: number;
  tint: number;
  paintFirst?: boolean;
  stamp?: string;
  daily: boolean;
  timing?: Timing;
  completions?: string[];
  counted?: boolean;
  stages: Stage[];
  ink: string;
  favorite?: string;
};
