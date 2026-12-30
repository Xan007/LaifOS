import type { EntityProfile, EntityState } from '@laifos/entities';

export type TodayFocusMode = null | 'tasks' | 'habits' | 'plans';

export type ArrivalLens = 'pulse' | 'heavy' | 'forge' | 'nudge' | 'echo' | 'spark';

export type ArrivalMood = 'calm' | 'heavy' | 'bright';

export type ArrivalActionId =
  | 'enter-heavy'
  | 'enter-calm'
  | 'enter-focus'
  | 'write-today'
  | 'write-free'
  | 'gentle-step'
  | 'talk-brief'
  | 'forge-thought'
  | 'new-plan'
  | 'draw-entity'
  | 'create-habit'
  | 'focus-tasks'
  | 'focus-habits'
  | 'focus-plans'
  | 'start-block'
  | 'raffle-task'
  | 'open-plan'
  | 'open-thought'
  | 'open-university'
  | 'open-training'
  | 'skip-today';

export interface ArrivalDoor {
  id: ArrivalActionId;
  label: string;
  hint?: string;
  targetId?: string;
  minutes?: number;
  tone?: 'soft' | 'accent' | 'neutral';
}

export interface ArrivalScene {
  lens: ArrivalLens;
  mood: ArrivalMood;
  line: string;
  host: EntityProfile | null;
  clip: EntityState;
  doors: ArrivalDoor[];
  aiEnriched?: boolean;
}

export interface ArrivalSignals {
  now: Date;
  entities: readonly EntityProfile[];
  hasJournalToday: boolean;
  nearbyTask?: { id: string; text: string; minutes?: number };
  pendingCount: number;
  canRaffle: boolean;
  duePlan?: { id: string; title: string; nextStep?: string };
  pendingHabit?: { id: string; label: string; minimalDefinition?: string };
  hasHabits: boolean;
  hasPlans: boolean;
  hasTrainingRoutines: boolean;
  nextClass?: { title: string; when: string };
  rescueThought?: { id: string; headline: string };
  suggestedThought?: { id: string; headline: string };
  phrase?: string | null;
}

export type DaySlot = 'morning' | 'evening';
