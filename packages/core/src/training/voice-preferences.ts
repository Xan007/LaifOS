export type WorkoutAudioMode = 'voice' | 'beeps' | 'muted';
export type WorkoutCountdownMode = 'off' | '3' | '5';
export type WorkoutTickMode = 'off' | 'always' | 'last30' | 'last25pct';
export type WorkoutPrepSeconds = 0 | 5 | 10 | 15;
export type WorkoutSecPerRep = 3 | 4 | 5;

export const WORKOUT_SOUND_THEMES = ['beep', 'bell', 'whistle'] as const;
export type WorkoutSoundTheme = typeof WORKOUT_SOUND_THEMES[number];

const soundEvents = ['prep', 'start', 'rest', 'middle', 'warning', 'count', 'tick', 'done', 'confirm'] as const;
export type WorkoutSound = typeof soundEvents[number];
type SoundOverrides = Partial<Record<WorkoutSound, WorkoutSoundTheme>>;

function parseSoundOverrides(raw: unknown): SoundOverrides {
  const result: SoundOverrides = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const event of soundEvents) {
    const id = WORKOUT_SOUND_THEMES.find(theme => theme === (raw as Record<string, unknown>)[event]);
    if (id && event !== 'tick') result[event] = id;
  }
  return result;
}

export interface WorkoutVoicePrefs {
  soundOverrides: SoundOverrides;
  soundTheme: WorkoutSoundTheme;
  mode: WorkoutAudioMode;
  countdown: WorkoutCountdownMode;
  countdownBeeps: boolean;
  halfway: boolean;
  tenSecWarning: boolean;
  transitions: boolean;
  restWarnings: boolean;
  announceExerciseNames: boolean;
  tickMode: WorkoutTickMode;
  tickSound: 'clock' | 'stopwatch';
  tickRamp: boolean;
  prepSeconds: WorkoutPrepSeconds;
  autoFlow: boolean;
  secPerRep: WorkoutSecPerRep;
  cheers: boolean;
  minimal: boolean;
  volume: number;
}

export const DEFAULT_WORKOUT_VOICE_PREFS: WorkoutVoicePrefs = {
  mode: 'voice',
  soundTheme: 'beep',
  soundOverrides: {},
  countdown: '3',
  countdownBeeps: true,
  halfway: true,
  tenSecWarning: true,
  transitions: true,
  restWarnings: true,
  announceExerciseNames: true,
  tickMode: 'off',
  tickSound: 'clock',
  tickRamp: true,
  prepSeconds: 5,
  autoFlow: false,
  secPerRep: 4,
  cheers: false,
  minimal: false,
  volume: 0.95,
};

function parseTickMode(raw: unknown): WorkoutTickMode {
  return raw === 'always' || raw === 'last30' || raw === 'last25pct' ? raw : 'off';
}

function parsePrepSeconds(raw: unknown): WorkoutPrepSeconds {
  return raw === 0 || raw === 5 || raw === 10 || raw === 15 ? raw : 5;
}

function parseSecPerRep(raw: unknown): WorkoutSecPerRep {
  return raw === 3 || raw === 4 || raw === 5 ? raw : 4;
}

export function normalizeWorkoutVoicePrefs(raw: unknown): WorkoutVoicePrefs {
  const defaults = DEFAULT_WORKOUT_VOICE_PREFS;
  if (!raw || typeof raw !== 'object') return { ...defaults };
  const input = raw as Record<string, unknown>;
  const transitions = input.transitions !== false && input.restWarnings !== false;
  const halfway = input.halfway !== false && input.tenSecWarning !== false;
  return {
    soundOverrides: parseSoundOverrides(input.soundOverrides),
    soundTheme: WORKOUT_SOUND_THEMES.find(id => id === input.soundTheme) ?? defaults.soundTheme,
    mode: input.mode === 'muted' || input.mode === 'beeps' ? input.mode : 'voice',
    countdown: input.countdown === 'off' || input.countdown === '5' ? input.countdown : '3',
    countdownBeeps: input.countdownBeeps !== false,
    transitions,
    restWarnings: transitions,
    halfway,
    tenSecWarning: halfway,
    announceExerciseNames: input.announceExerciseNames !== false,
    tickMode: parseTickMode(input.tickMode),
    tickSound: input.tickSound === 'stopwatch' ? 'stopwatch' : 'clock',
    tickRamp: input.tickRamp !== false,
    prepSeconds: parsePrepSeconds(input.prepSeconds),
    autoFlow: input.autoFlow === true,
    secPerRep: parseSecPerRep(input.secPerRep),
    cheers: input.cheers === true,
    minimal: input.minimal === true,
    volume:
      typeof input.volume === 'number' && Number.isFinite(input.volume)
        ? Math.min(1, Math.max(0, input.volume))
        : defaults.volume,
  };
}

export function effectiveWorkoutVoicePrefs(saved: WorkoutVoicePrefs): WorkoutVoicePrefs {
  return saved.minimal
    ? {
        ...saved,
        countdown: '3',
        tickMode: 'off',
        transitions: false,
        restWarnings: false,
        halfway: false,
        tenSecWarning: false,
        announceExerciseNames: false,
        cheers: false,
      }
    : saved;
}

/**
 * Determines whether the per-second watch tick should play at `secRemaining`,
 * and returns its normalized intensity in `[0..1]` for optional volume/pitch ramping.
 */
export function resolveSecondTick(
  prefs: Pick<WorkoutVoicePrefs, 'tickMode' | 'tickRamp' | 'countdown'>,
  secRemaining: number,
  totalSec: number,
): { play: boolean; intensity: number } {
  if (prefs.tickMode === 'off' || secRemaining <= 0) return { play: false, intensity: 0 };
  const cdLimit = prefs.countdown === 'off' ? 0 : Number(prefs.countdown);
  if (secRemaining <= cdLimit) return { play: false, intensity: 0 };

  let windowSec = Math.max(1, totalSec);
  if (prefs.tickMode === 'last30') {
    if (secRemaining > 30) return { play: false, intensity: 0 };
    windowSec = Math.min(30, Math.max(1, totalSec));
  } else if (prefs.tickMode === 'last25pct') {
    windowSec = Math.max(5, Math.ceil(totalSec * 0.25));
    if (secRemaining > windowSec) return { play: false, intensity: 0 };
  }

  if (!prefs.tickRamp) return { play: true, intensity: 0.5 };
  const progress = 1 - Math.min(1, Math.max(0, (secRemaining - 1) / Math.max(1, windowSec - 1)));
  return { play: true, intensity: Number(progress.toFixed(3)) };
}

export const WORKOUT_CUES = {
  prep: 'Prepárate.',
  thirty: 'Treinta segundos.',
  fifteen: 'Quince segundos.',
  start: 'Empieza.',
  halfway: 'Mitad.',
  ten: 'Diez segundos.',
  change: 'Cambio.',
  rest: 'Descansa.',
  last: 'Última serie.',
  done: 'Terminado.',
} as const;

export const COUNTDOWN = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'] as const;

export function workoutCueList(prefs: WorkoutVoicePrefs): readonly string[] {
  const p = effectiveWorkoutVoicePrefs(prefs);
  const c = WORKOUT_CUES;
  return [
    ...COUNTDOWN.slice(0, p.countdown === 'off' ? 0 : Number(p.countdown)).reverse(),
    ...(p.transitions ? [...(p.prepSeconds ? [c.prep] : []), c.start] : []),
    ...(p.transitions || p.restWarnings ? [c.change] : []),
    ...(p.restWarnings ? [...(p.transitions ? [] : [c.start]), c.rest, c.last] : []),
    ...(p.halfway ? [c.halfway] : []),
    ...(p.tenSecWarning ? [c.ten] : []),
    ...(p.halfway || p.tenSecWarning ? [c.thirty, ...(p.restWarnings ? [c.fifteen] : [])] : []),
    ...(p.minimal ? [] : [c.done]),
  ];
}

const GENERIC_EXERCISE_RE =
  /^(?:trabajo|descanso|preparaci[oó]n|prep[aá]rate|amrap|libre|ejercicio|ronda\s*\d+|vuelta\s*\d+)$/i;

export function formatSpokenExerciseName(name: string): string {
  const clean = name
    .replace(/^\s*(?:Sigue:\s*)?(?:(?:Ronda|Vuelta)\s+\d+[:,]\s*)?/i, '')
    .split(/[()[\]{}:;.!?,\/|\n\r—–]|\s+-\s+|\s+(?:con|en|sobre|para|usando|sin)\s+/iu)[0]!
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').slice(0, 5);
  while (words.join(' ').length > 44) words.pop();
  return words.join(' ').replace(/\s+(?:de|la|los|las|el|y|a)$/iu, '');
}

export function formatSpokenDuration(seconds: number): string {
  const sec = Math.max(0, Math.round(seconds));
  if (sec === 0) return '';
  if (sec === 1) return 'un segundo';
  if (sec < 60) return `${sec} segundos`;
  if (sec === 60) return 'un minuto';
  if (sec === 90) return 'un minuto y medio';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const minLabel = mins === 1 ? 'un minuto' : `${mins} minutos`;
  return rem === 0 ? minLabel : `${minLabel} ${rem}`;
}

export function formatSpokenExerciseIntro(
  name?: string,
  target?: number,
  mode?: 'reps' | 'hold',
): string {
  const short = formatSpokenExerciseName(name ?? '');
  if (!short || GENERIC_EXERCISE_RE.test(short)) return '';
  if (mode === 'hold' && target && target > 0) {
    return `${short}, ${formatSpokenDuration(target)}`;
  }
  if (mode === 'reps' && target && target > 0) {
    return `${short}, ${target} ${target === 1 ? 'repetición' : 'repeticiones'}`;
  }
  return short;
}

export function formatSpokenRestStart(opts?: {
  restSeconds?: number;
  nextName?: string;
  nextTarget?: number;
  nextMode?: 'reps' | 'hold';
  includeName?: boolean;
  isLastSet?: boolean;
}): string {
  const dur = opts?.restSeconds && opts.restSeconds >= 5 ? formatSpokenDuration(opts.restSeconds) : '';
  const restPart = dur ? `Descansa ${dur}.` : WORKOUT_CUES.rest;
  if (opts?.includeName === false) {
    return opts.isLastSet ? `${restPart} Última serie.` : restPart;
  }
  const intro = formatSpokenExerciseIntro(opts?.nextName, opts?.nextTarget, opts?.nextMode);
  if (intro) {
    return opts?.isLastSet
      ? `${restPart} Última serie: ${intro}.`
      : `${restPart} Siguiente: ${intro}.`;
  }
  return opts?.isLastSet ? `${restPart} Última serie.` : restPart;
}

export function parseTempoSeconds(tempo?: string): number | null {
  if (!tempo) return null;
  const parts = tempo.trim().split(/[-/\s]+/).map((p) => Number(p));
  if (parts.length < 3 || parts.length > 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 15)) {
    return null;
  }
  const sum = parts.reduce((acc, n) => acc + n, 0);
  return sum >= 2 && sum <= 20 ? sum : null;
}

export function estimateSetDurationSec(
  targetRepsOrSec: number,
  mode: 'reps' | 'hold',
  secPerRep: WorkoutSecPerRep = 4,
  tempo?: string,
): number {
  if (mode === 'hold') return Math.max(5, Math.round(targetRepsOrSec));
  const reps = Math.max(1, Math.round(targetRepsOrSec));
  const perRep = parseTempoSeconds(tempo) ?? secPerRep;
  return Math.min(180, Math.max(10, Math.round(reps * perRep)));
}

export type WorkoutCoachPreset = 'minimal' | 'companion' | 'coach';

export const WORKOUT_COACH_PRESETS: Record<WorkoutCoachPreset, Partial<WorkoutVoicePrefs>> = {
  minimal: { mode: 'voice', minimal: true, cheers: false },
  companion: {
    mode: 'voice', minimal: false, countdown: '3', transitions: true, restWarnings: true,
    halfway: true, tenSecWarning: true, announceExerciseNames: true, cheers: true, prepSeconds: 5, tickMode: 'off',
  },
  coach: {
    mode: 'voice', minimal: false, countdown: '5', transitions: true, restWarnings: true,
    halfway: true, tenSecWarning: true, announceExerciseNames: true, cheers: true, prepSeconds: 10, tickMode: 'last30',
  },
};

export const WORKOUT_COACH_PRESET_LABELS: Record<WorkoutCoachPreset, string> = {
  minimal: 'Mínimo',
  companion: 'Compañero',
  coach: 'Entrenador',
};

export function applyWorkoutCoachPreset(prefs: WorkoutVoicePrefs, preset: WorkoutCoachPreset): WorkoutVoicePrefs {
  return normalizeWorkoutVoicePrefs({ ...prefs, ...WORKOUT_COACH_PRESETS[preset] });
}

/** Returns the preset the prefs match exactly, or undefined when customised. */
export function detectWorkoutCoachPreset(prefs: WorkoutVoicePrefs): WorkoutCoachPreset | undefined {
  if (prefs.mode !== 'voice') return undefined;
  const entries = Object.keys(WORKOUT_COACH_PRESETS) as WorkoutCoachPreset[];
  return entries.find((id) => {
    const preset = WORKOUT_COACH_PRESETS[id] as Record<string, unknown>;
    return Object.entries(preset).every(([key, value]) => (prefs as unknown as Record<string, unknown>)[key] === value);
  });
}

/**
 * Picks a line that avoids the most recent ones. recent is mutated and capped
 * to half the pool so every line eventually returns. Returns the pool index.
 */
export function pickCheerIndex(pool: readonly string[], recent: number[], random: () => number = Math.random): number {
  if (pool.length === 0) return -1;
  const unique = pool.map((_line, i) => i).filter((i) => pool.indexOf(pool[i]!) === i);
  let choices = unique.filter((i) => !recent.includes(i));
  if (choices.length === 0) {
    choices = unique.filter((i) => i !== recent.at(-1));
    recent.length = 0;
  }
  if (choices.length === 0) choices = unique;
  const pick = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))]!;
  recent.push(pick);
  const cap = Math.max(1, Math.floor(unique.length / 2));
  while (recent.length > cap) recent.shift();
  return pick;
}
