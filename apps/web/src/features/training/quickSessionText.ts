import {
  normalizeExerciseText, QUICK_SESSION_PATTERNS,
  type CalisthenicsExercise, type QuickSessionDraftItem,
} from '@laifos/core';
import { fullKnowledgeCatalog, forLibrary } from './discoveryCatalog';
import { buildQuickExercise } from './trainingSessionHelpers';

const aliases: Record<string, string> = {
  flexion: 'flexiones normales', flexiones: 'flexiones normales', lagartijas: 'flexiones normales',
  'push ups': 'flexiones normales', pushups: 'flexiones normales',
  sentadilla: 'sentadilla libre', sentadillas: 'sentadilla libre', squats: 'sentadilla libre',
  plancha: 'plancha frontal', plank: 'plancha frontal', dominada: 'dominadas', 'pull ups': 'dominadas',
};

export function quickCatalog(exercises: readonly CalisthenicsExercise[]) {
  const base = fullKnowledgeCatalog();
  return [...exercises.filter(ex => !ex.deletedAt), ...base.filter(ex =>
    !exercises.some(other => other.id === ex.id || normalizeExerciseText(other.name) === normalizeExerciseText(ex.name))).map(ex => forLibrary(ex, exercises))];
}

export function findQuickExercise(name: string, catalog: readonly CalisthenicsExercise[]) {
  const key = normalizeExerciseText(name).replace(/\s+/g, ' ');
  return catalog.find(ex => normalizeExerciseText(ex.name) === key)
    ?? catalog.find(ex => ex.alias && normalizeExerciseText(ex.alias) === key)
    ?? catalog.find(ex => normalizeExerciseText(ex.name) === aliases[key]);
}

export function parseQuickText(text: string, catalog: readonly CalisthenicsExercise[], existing: QuickSessionDraftItem[]) {
  const items = [...existing];
  const pending: string[] = [];
  for (const raw of text.split(/(?<!\d)[,.]|[,.](?!\d)|[;\n+!]|\s+(?:y(?: luego| después)?|luego|después)\s+/i)) {
    if (!raw.trim()) continue;
    const part = normalizeExerciseText(raw).replace(/^(?:(?:hoy|ayer|hice|termine|tambien|unas?|unos?)\s+)+/, '');
    const match = /^(?:([^\d]+?)\s+)?(?:(\d+)\s*(?:[x×]|series?\s+de)\s*)?(\d+)\s*(repeticiones|reps?|segundos?|segs?|s|minutos?|min)?(?:\s+(?:de\s+)?(.+))?$/.exec(part);
    const [, before, count, amount, unit, after] = match ?? [];
    const ex = findQuickExercise(before || after || '', catalog);
    const setsCount = Number(count ?? 1);
    const repsOrSec = Number(amount) * (unit?.startsWith('min') ? 60 : 1);
    const index = items.findIndex(item => item.exerciseId === ex?.id);
    const prev = items[index];
    if (!ex || (before && after) || (unit && (ex.mode === 'hold') !== !unit.startsWith('rep'))
      || !(repsOrSec >= 1 && repsOrSec <= 3600) || setsCount < 1 || setsCount + (prev?.setsCount ?? 0) > 20
      || (!prev && items.length >= 40)) {
      pending.push(raw.trim());
      continue;
    }
    if (prev) {
      const values = prev.detailed ? prev.detailedSets : Array<number>(prev.setsCount).fill(prev.repsOrSec);
      items[index] = { ...prev, detailed: true, setsCount: prev.setsCount + setsCount,
        detailedSets: [...values, ...Array<number>(setsCount).fill(repsOrSec)] };
    } else {
      items.push({ exerciseId: ex.id, name: ex.name, mode: ex.mode, setsCount, repsOrSec,
        detailed: false, detailedSets: [], isAdHoc: false });
    }
  }
  return { items, pending: pending.join(', ') };
}

export function quickExercise(item: QuickSessionDraftItem) {
  const pattern = QUICK_SESSION_PATTERNS.find(opt => opt.id === item.quickPattern)!;
  return { ...buildQuickExercise(item.name), id: item.exerciseId, mode: item.mode, pattern: pattern.pattern,
    primaryMuscles: [...pattern.primaryMuscles], secondaryMuscles: [...pattern.secondaryMuscles] };
}
