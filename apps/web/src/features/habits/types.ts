import type { Timing, Habit as CoreHabit } from '@laifos/core';
export type HabitKind = 'positive' | 'negative' | 'dual';
export type HabitRhythm = 'free' | 'weekly';

export interface Habit extends Pick<
  CoreHabit,
  | 'successDefinition'
  | 'minimalDefinition'
  | 'contextNote'
  | 'whyWant'
  | 'whyAvoid'
  | 'species'
  | 'fullLeafHue'
  | 'minimalLeafHue'
  | 'generations'
  | 'roots'
  | 'weeklyTarget'
  | 'pausedWeekStart'
  | 'linkedTraining'
  | 'burnedLeaves'
  | 'lastQuotaCheckWeek'
> {
  id: string;
  label: string;
  kind: HabitKind;
  positiveLabel?: string;
  negativeLabel?: string;
  rhythm: HabitRhythm;
  timing?: Timing;
  /** Scheduled weekday indices (0=L .. 6=D) when rhythm === 'weekly' */
  days: number[];
  /** Optional gentle reminder time (HH:mm) */
  reminder?: string;
  /** Pinned habits show as compact pills in Hoy (max 3 recommended) */
  pinnedInHoy: boolean;
  /** Paused habits are hidden from Hoy and grouped under Pausados */
  paused: boolean;
  log: Record<string, Mark[]>;
  /** Optional branch slotId chosen by the user per calendar dateKey. */
  pendingReviews?: Record<string, boolean>;
  leafNotes?: Record<string, string>;
  leafSlots?: Record<string, string>;
}

export type Mark = 'pos' | 'neg' | 'minimal';
export type RecordAction =
  | Mark
  | 'undo'
  | 'undoNegative'
  | { friction: string }
  | { editLeaf: { date: string; leafType: 'full' | 'minimal'; note: string } | null }
  | { leaf: 'full' | 'minimal'; slotId?: string; note?: string; pendingReview?: boolean };
export type HabitDraft = Omit<
  Habit,
  'id' | 'paused' | 'log' | 'leafSlots' | 'pendingReviews' | 'leafNotes' | 'generations' | 'burnedLeaves' | 'lastQuotaCheckWeek' | 'pausedWeekStart'
>;
