import type {
  CookCoachMessage,
  CookSession,
  CookStepReminder,
  CookTimer,
  CookTimerReminder,
  CookTrack,
  CookTrackColor,
  RecipeStep,
  ShoppingGroup,
} from '../schemas/shopping.ts';

export interface DetectedStepTimer {
  seconds: number;
  maxSeconds?: number;
  label: string;
  shortLabel: string;
  perSide?: boolean;
  track?: string;
  smartExtendSeconds?: number;
  rounds?: number;
  roundLabel?: string;
  reminders?: CookTimerReminder[];
}

export interface StepDependencyStatus {
  ready: boolean;
  completedLabels: string[];
  waiting: Array<{
    stepId: string;
    label: string;
    visualCue?: string;
    remainingMs?: number;
    running: boolean;
  }>;
}

export interface TriggeredTimerReminder {
  timer: CookTimer;
  reminder: CookTimerReminder;
}

const TRACK_COLORS: readonly CookTrackColor[] = ['sage', 'amber', 'sky', 'terracotta', 'plum', 'slate'];

export function stepRemindersToTimerReminders(
  reminders?: readonly CookStepReminder[],
  timerIdPrefix = 'rem',
): CookTimerReminder[] | undefined {
  if (!reminders?.length) return undefined;
  return reminders.map((r, idx) => ({
    id: r.id ?? `${timerIdPrefix}-${idx + 1}`,
    ...(r.atSeconds != null ? { atElapsedMs: Math.max(1000, Math.round(r.atSeconds * 1000)) } : {}),
    ...(r.beforeEndSeconds != null ? { beforeEndMs: Math.max(1000, Math.round(r.beforeEndSeconds * 1000)) } : {}),
    message: r.message,
    speak: r.speak ?? true,
    fired: false,
  }));
}

export const STALE_TIMER_MS = 30 * 60_000; // 30 min after expiry

export function formatDurationLabel(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  if (safe < 60) return `${safe} s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    if (mins > 0) return `${hours} h ${mins} min`;
    return `${hours} h`;
  }
  if (secs > 0) return `${mins} min ${secs} s`;
  return `${mins} min`;
}

function unitToSeconds(unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith('h')) return 3600;
  if (u.startsWith('s')) return 1;
  return 60;
}

interface RawMatch {
  start: number;
  seconds: number;
  maxSeconds?: number;
  shortLabel: string;
  perSide?: boolean;
}

/**
 * Extracts all actionable timers from a recipe step in chronological reading order:
 * - Natural Spanish phrases ("media hora", "cuarto de hora", "un minuto", "un par de minutos")
 * - Compound durations ("1 hora 30 min", "1 min 30 s")
 * - Ranges ("8 a 10 min" -> starts at safe minimum 8 min with range display)
 * - "por lado" / "cada lado" cues
 * - Multiple durations in one step ("Sofríe 30 s, dora 3 min por lado y cocina 15 min")
 */
export function detectStepTimers(
  step: Pick<
    RecipeStep,
    | 'text'
    | 'durationMinutes'
    | 'durationSeconds'
    | 'timerLabel'
    | 'track'
    | 'reminders'
    | 'smartExtendSeconds'
    | 'rounds'
    | 'roundLabel'
  >,
  fallbackLabel = 'Temporizador',
): DetectedStepTimer[] {
  const text = step.text ?? '';
  const matches: RawMatch[] = [];
  const usedSpans: Array<[number, number]> = [];

  const overlaps = (start: number, end: number) =>
    usedSpans.some(([s, e]) => start < e && end > s);

  const hasPerSideAfter = (end: number) =>
    /^\s*(?:por\s+(?:cada\s+)?lado|de\s+cada\s+lado|per\s+side)\b/i.test(text.slice(end, end + 24));

  // 1. Compound hours + minutes: "1 hora 30 min", "1 h y 15 minutos", "2h 20m"
  const compoundHoursRe =
    /(\d+(?:[.,]\d+)?)\s*(?:h(?:ora)?s?)\s*(?:y\s*)?(\d+(?:[.,]\d+)?)\s*(?:min(?:uto)?s?|m)\b/gi;
  for (const match of text.matchAll(compoundHoursRe)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const hours = Number(match[1].replace(',', '.'));
    const mins = Number(match[2].replace(',', '.'));
    if (!Number.isFinite(hours) || !Number.isFinite(mins) || (hours <= 0 && mins <= 0)) continue;
    const seconds = Math.round(hours * 3600 + mins * 60);
    usedSpans.push([start, end]);
    matches.push({ start, seconds, shortLabel: formatDurationLabel(seconds) });
  }

  // 2. Compound minutes + seconds: "1 min 30 s", "2 minutos y 30 segundos"
  const compoundMinsRe =
    /(\d+(?:[.,]\d+)?)\s*(?:min(?:uto)?s?|m)\s*(?:y\s*)?(\d+(?:[.,]\d+)?)\s*(?:seg(?:undo)?s?|s)\b/gi;
  for (const match of text.matchAll(compoundMinsRe)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (overlaps(start, end)) continue;
    const mins = Number(match[1].replace(',', '.'));
    const secs = Number(match[2].replace(',', '.'));
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || (mins <= 0 && secs <= 0)) continue;
    const seconds = Math.round(mins * 60 + secs);
    usedSpans.push([start, end]);
    matches.push({ start, seconds, shortLabel: formatDurationLabel(seconds) });
  }

  // 3. Natural Spanish phrases: "media hora", "1/2 hora", "cuarto de hora", "un minuto", "un par de minutos"
  const naturalPhrases: ReadonlyArray<readonly [RegExp, number]> = [
    [/\b(?:media|1\/2)\s+hora\b/gi, 1800],
    [/\b(?:un\s+)?cuarto\s+de\s+hora\b/gi, 900],
    [/\buna\s+hora\b/gi, 3600],
    [/\bun\s+par\s+de\s+minutos\b/gi, 120],
    [/\bun\s+minuto\b/gi, 60],
  ];
  for (const [pattern, seconds] of naturalPhrases) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      if (overlaps(start, end)) continue;
      usedSpans.push([start, end]);
      const perSide = hasPerSideAfter(end);
      matches.push({
        start,
        seconds,
        shortLabel: `${formatDurationLabel(seconds)}${perSide ? ' / lado' : ''}`,
        perSide,
      });
    }
  }

  // 4. Ranges & single numeric durations: "8 a 10 min", "5-7 minutos", "30 segundos", "2 horas"
  const singleOrRangeRe =
    /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|a|to)\s*(\d+(?:[.,]\d+)?))?\s*(horas?|hrs?|h|minutos?|mins?|min|segundos?|segs?|seg|s)\b/gi;
  for (const match of text.matchAll(singleOrRangeRe)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (overlaps(start, end)) continue;
    const first = Number(match[1].replace(',', '.'));
    const second = match[2] ? Number(match[2].replace(',', '.')) : undefined;
    const mult = unitToSeconds(match[3]);
    if (!Number.isFinite(first) || first <= 0) continue;
    const minSec = Math.round(first * mult);
    const maxSec = second && Number.isFinite(second) && second > first ? Math.round(second * mult) : undefined;
    if (minSec < 5 || minSec > 24 * 3600) continue;
    usedSpans.push([start, end]);
    const perSide = hasPerSideAfter(end);

    const baseShort = maxSec
      ? mult === 60
        ? `${match[1].replace('.', ',')}–${match[2]!.replace('.', ',')} min`
        : mult === 3600
          ? `${match[1].replace('.', ',')}–${match[2]!.replace('.', ',')} h`
          : `${match[1]}–${match[2]} s`
      : formatDurationLabel(minSec);

    matches.push({
      start,
      seconds: minSec,
      ...(maxSec ? { maxSeconds: maxSec } : {}),
      shortLabel: `${baseShort}${perSide ? ' / lado' : ''}`,
      perSide,
    });
  }

  // Sort strictly in chronological reading order within the step
  matches.sort((a, b) => a.start - b.start);

  // 5. Explicit structured durationSeconds or durationMinutes (prepend if not already covered)
  const explicitSec =
    step.durationSeconds != null && step.durationSeconds > 0
      ? Math.round(step.durationSeconds)
      : step.durationMinutes != null && step.durationMinutes > 0
        ? Math.round(step.durationMinutes * 60)
        : undefined;
  if (explicitSec != null) {
    const alreadyPresent = matches.some(
      (t) =>
        Math.abs(t.seconds - explicitSec) < 30 ||
        (t.maxSeconds != null && Math.abs(t.maxSeconds - explicitSec) < 30),
    );
    if (!alreadyPresent) {
      matches.unshift({
        start: -1,
        seconds: explicitSec,
        shortLabel: formatDurationLabel(explicitSec),
      });
    }
  }

  // Deduplicate identical durations while keeping chronological order
  const deduped: RawMatch[] = [];
  for (const item of matches) {
    if (!deduped.some((d) => d.seconds === item.seconds && d.maxSeconds === item.maxSeconds)) {
      deduped.push(item);
    }
  }

  const baseLabel = step.timerLabel?.trim() || fallbackLabel;
  const convertedReminders = stepRemindersToTimerReminders(step.reminders);
  const sliced = deduped.slice(0, 4);
  return sliced.map((item, idx) => {
    const inferredRounds = step.rounds ?? (item.perSide ? 2 : undefined);
    const inferredRoundLabel = step.roundLabel ?? (item.perSide ? 'Lado' : inferredRounds ? 'Vuelta' : undefined);
    return {
      seconds: item.seconds,
      ...(item.maxSeconds ? { maxSeconds: item.maxSeconds } : {}),
      ...(item.perSide ? { perSide: true } : {}),
      ...(step.track ? { track: step.track } : {}),
      ...(step.smartExtendSeconds ? { smartExtendSeconds: step.smartExtendSeconds } : {}),
      ...(idx === 0 && inferredRounds ? { rounds: inferredRounds, roundLabel: inferredRoundLabel } : {}),
      ...(idx === 0 && convertedReminders?.length ? { reminders: convertedReminders } : {}),
      label: sliced.length > 1 ? `${baseLabel} (${item.shortLabel})` : baseLabel,
      shortLabel: item.shortLabel,
    };
  });
}

/**
 * Returns the step's explicit durationMinutes, or detects durations like
 * "8 min", "5-7 minutos", "1 hora", "1 a 2 h" from the step text.
 */
export function detectStepMinutes(step: Pick<RecipeStep, 'text' | 'durationMinutes'>): number | undefined {
  if (step.durationMinutes != null && step.durationMinutes > 0) return step.durationMinutes;
  const match = step.text
    .toLowerCase()
    .match(/(\d+(?:[.,]\d+)?)\s*(?:-|a|–)?\s*(\d+(?:[.,]\d+)?)?\s*(min(?:uto)?s?|h(?:ora)?s?)\b/);
  if (!match) return undefined;
  const rawUpper = (match[2] ?? match[1])?.replace(',', '.');
  const value = Number(rawUpper);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const isHours = (match[3] ?? '').startsWith('h');
  return Math.round(isHours ? value * 60 : value);
}

/**
 * Returns ingredients needed for a specific step. Uses step.ingredients when present,
 * otherwise matches group items whose name appears in step.text.
 */
export function stepIngredients(
  step: Pick<RecipeStep, 'text' | 'ingredients'>,
  groupItems: ShoppingGroup['items'],
): string[] {
  if (step.ingredients && step.ingredients.length > 0) return step.ingredients;
  const haystack = step.text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matched: string[] = [];
  for (const item of groupItems) {
    const needle = item.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    if (!needle || needle.length < 3) continue;
    const firstWord = needle.split(/\s+/)[0] ?? needle;
    if (haystack.includes(needle) || (firstWord.length >= 4 && haystack.includes(firstWord))) {
      matched.push(`${item.quantity} ${item.unit} ${item.name}`.trim());
    }
  }
  return matched;
}

export function scaleIngredientLabel(quantity: number, unit: string, name: string, scale = 1): string {
  const scaled = Number((quantity * (scale > 0 ? scale : 1)).toFixed(2));
  const cleanQty = Number.isInteger(scaled) ? String(scaled) : String(scaled).replace('.', ',');
  return `${cleanQty} ${unit} ${name}`.trim();
}

export function createTimerSeconds(
  id: string,
  label: string,
  seconds: number,
  now = Date.now(),
  stepId?: string,
  options?: {
    track?: string;
    reminders?: CookTimerReminder[];
    smartExtendSeconds?: number;
    roundTotal?: number;
    roundLabel?: string;
  },
): CookTimer {
  const safeSec = Math.max(1, Math.round(seconds));
  const totalMs = safeSec * 1000;
  return {
    id,
    label,
    totalMs,
    initialDurationMs: totalMs,
    extendedSeconds: 0,
    endsAt: now + totalMs,
    ...(stepId ? { stepId } : {}),
    ...(options?.track ? { track: options.track } : {}),
    ...(options?.smartExtendSeconds ? { smartExtendSeconds: options.smartExtendSeconds } : {}),
    ...(options?.roundTotal && options.roundTotal >= 2
      ? {
          roundCurrent: 1,
          roundTotal: options.roundTotal,
          roundLabel: options.roundLabel ?? 'Lado',
        }
      : {}),
    ...(options?.reminders?.length
      ? { reminders: options.reminders.map((r) => ({ ...r, fired: false })) }
      : {}),
  };
}

export function computeSmartExtendSeconds(
  timerOrTotalSeconds: Pick<CookTimer, 'totalMs' | 'smartExtendSeconds'> | number,
): number {
  if (typeof timerOrTotalSeconds !== 'number' && timerOrTotalSeconds.smartExtendSeconds) {
    return timerOrTotalSeconds.smartExtendSeconds;
  }
  const totalSec =
    typeof timerOrTotalSeconds === 'number'
      ? timerOrTotalSeconds
      : Math.round((timerOrTotalSeconds.totalMs ?? 300_000) / 1000);
  if (totalSec < 120) return 30;
  if (totalSec <= 300) return 60;
  if (totalSec <= 780) return 120;
  if (totalSec <= 1800) return 300;
  return 600;
}

export function formatShortDelta(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  if (safe < 60) return `+${safe}s`;
  const mins = Math.round(safe / 60);
  return `+${mins}m`;
}

export function advanceTimerRound(timer: CookTimer, now = Date.now()): CookTimer {
  const durationMs = Math.max(1000, timer.totalMs ?? 60_000);
  const nextRound =
    timer.roundTotal && timer.roundCurrent
      ? Math.min(timer.roundTotal, timer.roundCurrent + 1)
      : timer.roundCurrent;
  return {
    ...timer,
    ...(nextRound != null ? { roundCurrent: nextRound } : {}),
    totalMs: durationMs,
    endsAt: now + durationMs,
    pausedRemainingMs: undefined,
    ...(timer.reminders?.length
      ? { reminders: timer.reminders.map((r) => ({ ...r, fired: false })) }
      : {}),
  };
}

export function createTimer(id: string, label: string, minutes: number, now = Date.now()): CookTimer {
  return createTimerSeconds(id, label, Math.max(1, minutes) * 60, now);
}

export function resetTimer(timer: CookTimer, now = Date.now()): CookTimer {
  const durationMs = Math.max(1000, timer.totalMs ?? 60_000);
  return {
    ...timer,
    totalMs: durationMs,
    endsAt: now + durationMs,
    pausedRemainingMs: undefined,
    ...(timer.reminders?.length
      ? { reminders: timer.reminders.map((r) => ({ ...r, fired: false })) }
      : {}),
  };
}

export function extendTimer(timer: CookTimer, deltaSeconds: number, now = Date.now()): CookTimer {
  const deltaMs = Math.round(deltaSeconds * 1000);
  const initialDurationMs = timer.initialDurationMs ?? timer.totalMs;
  const extendedSeconds = (timer.extendedSeconds ?? 0) + Math.round(deltaSeconds);
  if (timer.pausedRemainingMs != null) {
    const nextRem = Math.max(1000, timer.pausedRemainingMs + deltaMs);
    return {
      ...timer,
      initialDurationMs,
      extendedSeconds,
      pausedRemainingMs: nextRem,
      totalMs: Math.max(timer.totalMs ?? nextRem, nextRem),
    };
  }
  const currentRem = remainingTimerMs(timer, now);
  const nextRem = Math.max(1000, currentRem + deltaMs);
  return {
    ...timer,
    initialDurationMs,
    extendedSeconds,
    endsAt: now + nextRem,
    totalMs: Math.max(timer.totalMs ?? nextRem, nextRem),
  };
}

export function pruneStaleTimers(timers: readonly CookTimer[], now = Date.now()): CookTimer[] {
  return timers.filter((t) => {
    if (t.pausedRemainingMs != null) return true;
    return now - t.endsAt <= STALE_TIMER_MS;
  });
}

export function remainingTimerMs(timer: CookTimer, now = Date.now()): number {
  if (timer.pausedRemainingMs != null) return Math.max(0, timer.pausedRemainingMs);
  return Math.max(0, timer.endsAt - now);
}

export function toggleTimer(timer: CookTimer, now = Date.now()): CookTimer {
  if (timer.pausedRemainingMs != null) {
    return {
      ...timer,
      endsAt: now + timer.pausedRemainingMs,
      pausedRemainingMs: undefined,
    };
  }
  return {
    ...timer,
    pausedRemainingMs: Math.max(0, timer.endsAt - now),
  };
}

export function formatTimerMs(ms: number): string {
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function cookProgressKey(groupId: string): string {
  return `laifos:cook-progress:${groupId}`;
}

function normalizeTrackKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Returns the ordered list of cooking tracks (stations/threads) for a recipe.
 * Combines explicit `group.tracks` with any `step.track` labels discovered on steps.
 */
export function deriveRecipeTracks(
  group: Pick<ShoppingGroup, 'tracks' | 'steps'>,
): CookTrack[] {
  const seen = new Map<string, CookTrack>();
  const ordered: CookTrack[] = [];

  const register = (idOrLabel: string, explicitLabel?: string, color?: CookTrackColor) => {
    const clean = idOrLabel.trim();
    if (!clean) return;
    const key = normalizeTrackKey(clean);
    if (seen.has(key)) return;
    const entry: CookTrack = {
      id: clean,
      label: explicitLabel?.trim() || clean,
      color: color ?? TRACK_COLORS[ordered.length % TRACK_COLORS.length],
    };
    seen.set(key, entry);
    ordered.push(entry);
  };

  for (const t of group.tracks ?? []) {
    register(t.id, t.label, t.color);
  }
  for (const step of group.steps ?? []) {
    if (!step.track) continue;
    const byId = ordered.find(
      (t) => normalizeTrackKey(t.id) === normalizeTrackKey(step.track!) || normalizeTrackKey(t.label) === normalizeTrackKey(step.track!),
    );
    if (!byId) register(step.track);
  }
  return ordered;
}

export function matchStepTrackId(
  stepTrack: string | undefined,
  tracks: readonly CookTrack[],
): string | undefined {
  if (!stepTrack) return undefined;
  const key = normalizeTrackKey(stepTrack);
  const found = tracks.find(
    (t) => normalizeTrackKey(t.id) === key || normalizeTrackKey(t.label) === key,
  );
  return found?.id ?? stepTrack.trim();
}

/**
 * Evaluates whether a step's dependencies (`dependsOn`) are satisfied or still running.
 */
export function resolveStepDependencies(
  step: Pick<RecipeStep, 'dependsOn'>,
  allSteps: readonly RecipeStep[],
  completedStepIds: readonly string[],
  timers: readonly CookTimer[],
  now = Date.now(),
): StepDependencyStatus {
  const deps = step.dependsOn ?? [];
  if (deps.length === 0) return { ready: true, completedLabels: [], waiting: [] };
  const doneSet = new Set(completedStepIds);
  const waiting: StepDependencyStatus['waiting'] = [];
  const completedLabels: string[] = [];

  for (const depId of deps) {
    const depStep = allSteps.find((s) => s.id === depId);
    const label = depStep?.title?.trim() || depStep?.timerLabel?.trim() || depStep?.text.slice(0, 40) || depId;
    if (doneSet.has(depId)) {
      completedLabels.push(label);
      continue;
    }
    // One expired side or sub-timer must not release the whole preparation.
    const related = timers.filter((t) => t.stepId === depId);
    const depTimer = related.find((t) =>
      t.pausedRemainingMs != null || remainingTimerMs(t, now) > 0 ||
      (t.roundCurrent ?? 1) < (t.roundTotal ?? 1),
    );
    const remMs = depTimer ? remainingTimerMs(depTimer, now) : undefined;
    if (related.length && !depTimer && !depStep?.visualCue) {
      completedLabels.push(label);
      continue;
    }
    waiting.push({
      stepId: depId,
      label,
      ...(depStep?.visualCue ? { visualCue: depStep.visualCue } : {}),
      ...(remMs != null ? { remainingMs: remMs } : {}),
      running: Boolean(depTimer && depTimer.pausedRemainingMs == null && (remMs ?? 0) > 0),
    });
  }

  return { ready: waiting.length === 0, completedLabels, waiting };
}

/**
 * Finds the best parallel step the user can work on right now while a passive/timed step runs.
 */
export function findParallelSuggestion(
  steps: readonly RecipeStep[],
  currentStep: RecipeStep,
  completedStepIds: readonly string[],
  timers: readonly CookTimer[],
  now = Date.now(),
): { step: RecipeStep; index: number } | null {
  const doneSet = new Set(completedStepIds);
  // Paused and unacknowledged timers also belong to work already started.
  const startedStepIds = new Set(timers.map((t) => t.stepId));
  const currentTrackKey = currentStep.track ? normalizeTrackKey(currentStep.track) : '';

  const isEligible = (s: RecipeStep) => {
    if (s.id === currentStep.id) return false;
    if (doneSet.has(s.id) || startedStepIds.has(s.id)) return false;
    return resolveStepDependencies(s, steps, completedStepIds, timers, now).ready;
  };

  // 1. Explicit `parallelWith` references (step IDs or track names)
  for (const ref of currentStep.parallelWith ?? []) {
    const refKey = normalizeTrackKey(ref);
    const idx = steps.findIndex(
      (s) =>
        isEligible(s) &&
        (s.id === ref || (s.track && normalizeTrackKey(s.track) === refKey)),
    );
    if (idx >= 0) return { step: steps[idx]!, index: idx };
  }

  // 2. Any eligible step on a DIFFERENT track (preferring active steps first)
  if (currentTrackKey) {
    const otherActiveIdx = steps.findIndex(
      (s) =>
        isEligible(s) &&
        s.track &&
        normalizeTrackKey(s.track) !== currentTrackKey &&
        s.kind !== 'passive',
    );
    if (otherActiveIdx >= 0) return { step: steps[otherActiveIdx]!, index: otherActiveIdx };

    const otherAnyIdx = steps.findIndex(
      (s) =>
        isEligible(s) &&
        (!s.track || normalizeTrackKey(s.track) !== currentTrackKey),
    );
    if (otherAnyIdx >= 0) return { step: steps[otherAnyIdx]!, index: otherAnyIdx };
  }

  // 3. For passive steps without explicit tracks, suggest the next eligible active step
  if (currentStep.kind === 'passive') {
    const curIdx = steps.findIndex((s) => s.id === currentStep.id);
    const nextIdx = steps.findIndex((s, i) => i > curIdx && isEligible(s) && s.kind !== 'passive');
    if (nextIdx >= 0) return { step: steps[nextIdx]!, index: nextIdx };
  }

  return null;
}

/**
 * Checks running timers for mid-way reminders (`atElapsedMs` or `beforeEndMs`) that are due.
 * Marks triggered reminders `fired: true` so each fires exactly once.
 */
export function checkTimerReminders(
  timers: readonly CookTimer[],
  now = Date.now(),
): { updatedTimers: CookTimer[]; triggered: TriggeredTimerReminder[]; changed: boolean } {
  const triggered: TriggeredTimerReminder[] = [];
  let changed = false;

  const updatedTimers = timers.map((t) => {
    if (!t.reminders?.length || t.pausedRemainingMs != null) return t;
    const remMs = remainingTimerMs(t, now);
    if (remMs <= 0) return t; // Final expiry is handled by timer-done alert
    const totalMs = t.totalMs ?? remMs;
    const elapsedMs = Math.max(0, totalMs - remMs);
    let timerChanged = false;

    const nextReminders = t.reminders.map((r) => {
      if (r.fired) return r;
      const dueByElapsed = r.atElapsedMs != null && elapsedMs >= r.atElapsedMs;
      const dueByBeforeEnd = r.beforeEndMs != null && remMs <= r.beforeEndMs;
      if (dueByElapsed || dueByBeforeEnd) {
        timerChanged = true;
        changed = true;
        const firedReminder: CookTimerReminder = { ...r, fired: true };
        triggered.push({ timer: t, reminder: firedReminder });
        return firedReminder;
      }
      return r;
    });

    return timerChanged ? { ...t, reminders: nextReminders } : t;
  });

  return { updatedTimers, triggered, changed };
}

/**
 * Merges an incoming remote `CookSession` (e.g. pushed by Gemini MCP) into the local session
 * without losing locally dismissed coach messages.
 */
export function mergeCookCoachMessages(
  local: readonly CookCoachMessage[],
  remote: readonly CookCoachMessage[],
): CookCoachMessage[] {
  const byId = new Map<string, CookCoachMessage>();
  for (const m of local) byId.set(m.id, m);
  for (const m of remote) {
    const existing = byId.get(m.id);
    if (!existing) {
      byId.set(m.id, m);
    } else {
      byId.set(m.id, {
        ...m,
        dismissedAt: existing.dismissedAt ?? m.dismissedAt,
      });
    }
  }
  return [...byId.values()]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-30);
}

export function isRemoteCookSessionNewer(
  localUpdatedAt: string | undefined,
  remote: CookSession | null,
): boolean {
  if (!remote?.updatedAt) return false;
  if (!localUpdatedAt) return true;
  return remote.updatedAt > localUpdatedAt;
}

export * from './cook-intelligence.ts';
