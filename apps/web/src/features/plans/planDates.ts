import type { Plan as CorePlan, Timing } from '@laifos/core';
import { daily, describe, occurrence, rhythm, shift, shortDate } from '../schedule/calendar';
import { all } from './paper';
import type { Plan } from './types';

export function planTiming(plan: Pick<Plan, 'timing' | 'daily'> | Pick<CorePlan, 'timing' | 'cadence'>): Timing | undefined {
  if (plan.timing) return plan.timing;
  const isDaily = 'daily' in plan ? plan.daily : plan.cadence === 'daily';
  return isDaily ? { repeat: daily() } : undefined;
}

export function planLabel(plan: Pick<Plan, 'timing' | 'daily' | 'completions'> | Pick<CorePlan, 'timing' | 'cadence' | 'completions'>, today: string) {
  return describe(planTiming(plan), plan.completions ?? [], today);
}

export function recordFill(before: Plan, after: Plan, today: string) {
  const timing = planTiming(after);
  const steps = all(after);
  const finished = steps.length > 0 && steps.every(step => step.art);
  if (finished && !before.keepsake?.finished) {
    after = { ...after, keepsake: { ...after.keepsake, finished: today } };
  } else if (!finished && after.keepsake?.finished) {
    after = { ...after, keepsake: { ...after.keepsake, finished: undefined, pinned: false } };
  }
  if (!timing?.repeat) return after;
  const log = before.completions ?? [];
  if (!finished && before.counted) return { ...after, completions: log.slice(0, -1), counted: false };
  if (!finished || before.counted || !all(before).some(step => !step.art)) return after;
  return { ...after, completions: [...log, today], counted: true };
}

export function canRestart(plan: Plan, today: string) {
  const timing = planTiming(plan);
  if (!timing?.repeat) return false;
  return !plan.counted || occurrence(timing, plan.completions, today).available;
}

export function isNewCycleReady(plan: Plan, today: string) {
  const steps = all(plan);
  return steps.length > 0 && steps.every(step => step.art) && !!plan.counted && canRestart(plan, today);
}

export type PlanAttentionKind = 'new-round' | 'due-repeat' | 'overdue' | 'due-date' | 'in-progress' | 'upcoming';

export interface PlanAttention {
  id: string;
  title: string;
  hue: number;
  followTheme: boolean;
  kind: PlanAttentionKind;
  isDueToday: boolean;
  cue: string;
  nextStep?: string;
  completed: number;
  total: number;
  rank: number;
  sortDate: string;
}

type PlanLike = CorePlan | Plan;

function extractSteps(plan: PlanLike): { label: string; done: boolean }[] {
  return plan.stages.flatMap(stage =>
    stage.steps.map(step =>
      'label' in step
        ? { label: step.label, done: Boolean(step.art) }
        : { label: step.text, done: Boolean(step.done || step.fill) },
    ),
  );
}

export function getPlanAttention(plan: PlanLike, today: string): PlanAttention | null {
  if ('deletedAt' in plan && plan.deletedAt) return null;
  const timing = planTiming(plan);
  if (timing?.paused) return null;

  const steps = extractSteps(plan);
  const total = steps.length;
  const completed = steps.filter(s => s.done).length;
  const remaining = total - completed;
  const nextStep = steps.find(s => !s.done)?.label;
  const hue = 'hue' in plan ? plan.hue : plan.colorHue;
  const followTheme = Boolean(plan.followTheme);
  const completions = plan.completions ?? [];

  if (timing?.repeat) {
    const status = occurrence(timing, completions, today);
    if (status.ended) return null;

    if (status.available) {
      if (total > 0 && remaining === 0 && plan.counted) {
        return {
          id: plan.id,
          title: plan.title,
          hue,
          followTheme,
          kind: 'new-round',
          isDueToday: true,
          cue: 'Nueva vuelta lista',
          nextStep: steps[0]?.label,
          completed,
          total,
          rank: 0,
          sortDate: today,
        };
      }
      if (remaining > 0 || total === 0) {
        return {
          id: plan.id,
          title: plan.title,
          hue,
          followTheme,
          kind: 'due-repeat',
          isDueToday: true,
          cue: timing.repeat.kind === 'quota'
            ? describe(timing, completions, today)
            : rhythm(timing.repeat),
          nextStep,
          completed,
          total,
          rank: 1,
          sortDate: today,
        };
      }
    }

    if (status.next && status.next > today && status.next <= shift(today, 3)) {
      const tomorrow = shift(today, 1);
      return {
        id: plan.id,
        title: plan.title,
        hue,
        followTheme,
        kind: 'upcoming',
        isDueToday: false,
        cue: status.next === tomorrow ? 'Mañana' : shortDate(status.next, today),
        nextStep: nextStep ?? steps[0]?.label,
        completed,
        total,
        rank: 5,
        sortDate: status.next,
      };
    }
    return null;
  }

  if (timing) {
    const status = occurrence(timing, completions, today);
    if (remaining > 0 || total === 0) {
      if (timing.until && timing.until < today) {
        return {
          id: plan.id,
          title: plan.title,
          hue,
          followTheme,
          kind: 'overdue',
          isDueToday: true,
          cue: 'Pasó el ' + shortDate(timing.until, today),
          nextStep,
          completed,
          total,
          rank: 1,
          sortDate: timing.until,
        };
      }
      if (status.available) {
        return {
          id: plan.id,
          title: plan.title,
          hue,
          followTheme,
          kind: 'due-date',
          isDueToday: true,
          cue: describe(timing, completions, today) || 'Hoy',
          nextStep,
          completed,
          total,
          rank: 2,
          sortDate: timing.until ?? timing.start ?? today,
        };
      }
      if (status.next && status.next > today && status.next <= shift(today, 3)) {
        const tomorrow = shift(today, 1);
        return {
          id: plan.id,
          title: plan.title,
          hue,
          followTheme,
          kind: 'upcoming',
          isDueToday: false,
          cue: status.next === tomorrow ? 'Mañana' : shortDate(status.next, today),
          nextStep,
          completed,
          total,
          rank: 5,
          sortDate: status.next,
        };
      }
    }
    return null;
  }

  if (completed > 0 && remaining > 0) {
    return {
      id: plan.id,
      title: plan.title,
      hue,
      followTheme,
      kind: 'in-progress',
      isDueToday: false,
      cue: `${completed} de ${total} pasos`,
      nextStep,
      completed,
      total,
      rank: 4,
      sortDate: today,
    };
  }

  return null;
}

export function getTodayPlans(plans: readonly PlanLike[], today: string): PlanAttention[] {
  return plans
    .map(plan => getPlanAttention(plan, today))
    .filter((entry): entry is PlanAttention => entry !== null)
    .sort((a, b) => a.rank - b.rank || a.sortDate.localeCompare(b.sortDate));
}

export function resetCorePlan(plan: CorePlan): CorePlan {
  return {
    ...plan,
    counted: false,
    keepsake: plan.counted ? { ...plan.keepsake, finished: undefined, lastRound: plan.stages } : plan.keepsake,
    updatedAt: new Date().toISOString(),
    stages: plan.stages.map(stage => ({
      ...stage,
      steps: stage.steps.map(step => ({
        ...step,
        done: false,
        fill: undefined,
        substeps: step.substeps?.map(sub => ({
          ...sub,
          done: false,
          fill: undefined,
        })),
      })),
    })),
  };
}
