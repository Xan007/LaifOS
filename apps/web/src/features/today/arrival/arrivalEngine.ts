import { displayLine, type EntityProfile, type EntityState } from '@laifos/entities';
import { getDaySlot, pickNextHost, readRecentLenses } from './arrivalStorage';
import type { ArrivalActionId, ArrivalDoor, ArrivalLens, ArrivalScene, ArrivalSignals } from './types';

function truncate(text: string, max: number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function hostClip(host: EntityProfile | null, preferred: readonly EntityState[]): EntityState {
  if (!host) return preferred[0] ?? 'idle';
  for (const state of preferred) {
    if (host.clips[state]) return state;
  }
  return 'idle';
}

export function hostGreetingLine(host: EntityProfile | null, variant: number): string | null {
  if (!host) return null;
  const unlocked = host.dialogues.find((d) => d.trigger === 'app:unlocked')?.lines ?? [];
  const ambient = host.dialogues.find((d) => d.trigger === 'ambient')?.lines ?? [];
  const pool = [...unlocked, ...ambient]
    .map((line) => displayLine(line))
    .filter((line) => line.length >= 6 && line.length <= 72);
  if (pool.length === 0) return null;
  return pool[Math.abs(variant) % pool.length];
}

function isVaultEmpty(signals: ArrivalSignals): boolean {
  return (
    !signals.hasJournalToday &&
    signals.pendingCount === 0 &&
    !signals.hasPlans &&
    !signals.hasHabits &&
    !signals.suggestedThought &&
    !signals.rescueThought &&
    !signals.nextClass
  );
}

function pickInitialLens(signals: ArrivalSignals, recentLenses: readonly ArrivalLens[]): ArrivalLens {
  if (isVaultEmpty(signals)) return 'spark';

  const slot = getDaySlot(signals.now);
  const available: ArrivalLens[] = ['pulse', 'forge'];
  if (signals.nearbyTask || signals.pendingHabit || signals.duePlan || signals.nextClass || signals.hasTrainingRoutines) {
    available.push('nudge');
  }
  if (signals.suggestedThought || signals.duePlan) {
    available.push('echo');
  }

  // Weight natural openings by time of day while avoiding back-to-back repetition.
  const preferredOrder: ArrivalLens[] =
    slot === 'evening'
      ? ['pulse', 'echo', 'forge', 'nudge']
      : ['pulse', 'nudge', 'forge', 'echo'];

  const valid = preferredOrder.filter((lens) => available.includes(lens));
  const last = recentLenses[0];
  const fresh = valid.filter((lens) => lens !== last);
  if (fresh.length > 0) {
    const daySeed = signals.now.getDate() + signals.now.getHours();
    return fresh[daySeed % fresh.length];
  }
  return valid[0] ?? 'pulse';
}

function buildHeavyDoors(): ArrivalDoor[] {
  return [
    { id: 'gentle-step', label: 'Despejar', hint: 'Abrir la vista simple de Hoy' },
    { id: 'write-today', label: 'Desahogarme', hint: 'Escribir en el diario' },
  ];
}

function buildPulseDoors(): ArrivalDoor[] {
  return [
    { id: 'enter-heavy', label: 'Hoy me cuesta' },
    { id: 'enter-calm', label: 'Quiero ir con calma' },
    { id: 'enter-focus', label: 'Tengo ganas de avanzar' },
  ];
}

function buildFocusDoors(signals: ArrivalSignals): ArrivalDoor[] {
  const doors: ArrivalDoor[] = [];

  if (signals.nearbyTask) {
    doors.push({
      id: 'start-block',
      label: `Empezar ${signals.nearbyTask.minutes ?? 5} min`,
      hint: truncate(signals.nearbyTask.text, 34),
      targetId: signals.nearbyTask.id,
      minutes: signals.nearbyTask.minutes ?? 5,
      tone: 'accent',
    });
  } else if (signals.canRaffle) {
    doors.push({
      id: 'raffle-task',
      label: 'Sortear 1 pendiente',
      hint: 'Dejar que el azar elija',
      tone: 'accent',
    });
  } else {
    doors.push({
      id: 'focus-tasks',
      label: 'Anotar 1 pendiente',
      hint: 'Sacarlo de la cabeza',
      tone: 'accent',
    });
  }

  if (signals.nextClass) {
    doors.push({
      id: 'open-university',
      label: truncate(signals.nextClass.title, 26),
      hint: signals.nextClass.when,
      tone: 'neutral',
    });
  } else if (signals.hasTrainingRoutines) {
    doors.push({
      id: 'open-training',
      label: 'Entrenar',
      hint: 'Abrir tus rutinas',
      tone: 'neutral',
    });
  } else if (signals.duePlan) {
    doors.push({
      id: 'open-plan',
      label: truncate(signals.duePlan.title, 26),
      hint: signals.duePlan.nextStep ? truncate(signals.duePlan.nextStep, 32) : 'Seguir este plan',
      targetId: signals.duePlan.id,
      tone: 'neutral',
    });
  } else {
    doors.push({
      id: 'focus-tasks',
      label: 'Ver pendientes',
      hint: signals.pendingCount > 0 ? `${signals.pendingCount} en camino` : 'Empezar lista corta',
      tone: 'neutral',
    });
  }

  if (signals.pendingHabit) {
    doors.push({
      id: 'focus-habits',
      label: truncate(signals.pendingHabit.label, 26),
      hint: 'Una hoja hoy',
      targetId: signals.pendingHabit.id,
      tone: 'neutral',
    });
  } else if (!signals.hasJournalToday) {
    doors.push({
      id: 'write-today',
      label: 'Escribir hoy',
      hint: 'Vaciar la mente rápido',
      tone: 'neutral',
    });
  } else {
    doors.push({
      id: 'new-plan',
      label: 'Armar un plan',
      hint: 'Post-it paso a paso',
      tone: 'neutral',
    });
  }

  return dedupeDoors(doors).slice(0, 3);
}

function buildNudgeDoors(signals: ArrivalSignals): ArrivalDoor[] {
  const doors: ArrivalDoor[] = [];

  if (!signals.hasJournalToday) {
    doors.push({
      id: 'write-today',
      label: 'Escribir hoy',
      hint: 'Dos minutos sin filtro',
      tone: 'accent',
    });
  }

  if (signals.canRaffle) {
    doors.push({
      id: 'raffle-task',
      label: 'Sortear 1 pendiente',
      hint: 'Sin pensar cuál va primero',
      tone: 'neutral',
    });
  } else if (signals.nearbyTask) {
    doors.push({
      id: 'start-block',
      label: `Empezar ${signals.nearbyTask.minutes ?? 5} min`,
      hint: truncate(signals.nearbyTask.text, 34),
      targetId: signals.nearbyTask.id,
      minutes: signals.nearbyTask.minutes ?? 5,
      tone: 'neutral',
    });
  }

  if (signals.pendingHabit) {
    doors.push({
      id: 'focus-habits',
      label: truncate(signals.pendingHabit.label, 26),
      hint: 'Marcar hoja mínima o completa',
      targetId: signals.pendingHabit.id,
      tone: 'neutral',
    });
  }

  if (signals.duePlan) {
    doors.push({
      id: 'open-plan',
      label: truncate(signals.duePlan.title, 26),
      hint: signals.duePlan.nextStep ? truncate(signals.duePlan.nextStep, 32) : 'Un paso del plan',
      targetId: signals.duePlan.id,
      tone: 'neutral',
    });
  }

  if (doors.length < 3) {
    doors.push({
      id: 'forge-thought',
      label: 'Soltar una idea',
      hint: 'Guardarla en Pensamientos',
      tone: 'neutral',
    });
  }
  if (doors.length < 3) {
    doors.push({
      id: 'focus-tasks',
      label: 'Solo pendientes',
      hint: 'Ver lo cercano en Hoy',
      tone: 'neutral',
    });
  }
  if (doors.length < 3) {
    doors.push({
      id: 'draw-entity',
      label: 'Crear una entidad',
      hint: 'Dibujar algo nuevo',
      tone: 'neutral',
    });
  }

  return dedupeDoors(doors).slice(0, 3);
}

function buildForgeDoors(signals: ArrivalSignals, variant: number): ArrivalDoor[] {
  const pool: ArrivalDoor[] = [
    {
      id: 'forge-thought',
      label: 'Soltar una idea',
      hint: 'Anotar un pensamiento suelto',
      tone: 'accent',
    },
    {
      id: 'new-plan',
      label: 'Crear un plan',
      hint: 'Post-it nuevo paso a paso',
      tone: 'neutral',
    },
    {
      id: 'draw-entity',
      label: signals.entities.length > 0 ? 'Otra entidad' : 'Dibujar una entidad',
      hint: 'Abrir el estudio de dibujo',
      tone: 'neutral',
    },
    {
      id: 'write-free',
      label: 'Escribir sin filtro',
      hint: 'Hoja nueva en Diario',
      tone: 'neutral',
    },
    {
      id: 'create-habit',
      label: 'Plantar un hábito',
      hint: 'Un árbol nuevo a tu ritmo',
      tone: 'neutral',
    },
  ];
  const offset = Math.abs(variant) % pool.length;
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
  return rotated.slice(0, 3);
}

function buildEchoDoors(signals: ArrivalSignals): ArrivalDoor[] {
  const doors: ArrivalDoor[] = [];
  const thought = signals.suggestedThought ?? signals.rescueThought;
  if (thought) {
    doors.push({
      id: 'open-thought',
      label: 'Retomar esta nota',
      hint: truncate(thought.headline, 36),
      targetId: thought.id,
      tone: 'accent',
    });
  }
  if (signals.duePlan) {
    doors.push({
      id: 'open-plan',
      label: truncate(signals.duePlan.title, 26),
      hint: signals.duePlan.nextStep ? truncate(signals.duePlan.nextStep, 32) : 'Un paso pendiente',
      targetId: signals.duePlan.id,
      tone: doors.length === 0 ? 'accent' : 'neutral',
    });
  }
  doors.push({
    id: 'write-today',
    label: getDaySlot(signals.now) === 'evening' ? 'Cerrar en 2 líneas' : 'Escribir hoy',
    hint: 'Diario sin distracciones',
    tone: 'neutral',
  });
  doors.push({
    id: 'forge-thought',
    label: 'Guardar otra idea',
    hint: 'Pensamiento rápido',
    tone: 'neutral',
  });
  return dedupeDoors(doors).slice(0, 3);
}

function buildSparkDoors(signals: ArrivalSignals): ArrivalDoor[] {
  return [
    {
      id: 'write-today',
      label: 'Escribir en el diario',
      hint: 'Abrir la entrada de hoy',
      tone: 'accent',
    },
    {
      id: 'focus-tasks',
      label: 'Anotar un pendiente',
      hint: 'Dejarlo fuera de tu cabeza',
      tone: 'neutral',
    },
    signals.entities.length === 0
      ? {
          id: 'draw-entity',
          label: 'Dibujar una entidad',
          hint: 'Tu primera compañía aquí',
          tone: 'neutral',
        }
      : {
          id: 'create-habit',
          label: 'Plantar 1 hábito',
          hint: 'Algo pequeño que cuidar',
          tone: 'neutral',
        },
  ];
}

function dedupeDoors(doors: ArrivalDoor[]): ArrivalDoor[] {
  const seen = new Set<string>();
  return doors.filter((door) => {
    const key = `${door.id}:${door.targetId ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function pickLine(lens: ArrivalLens): string {
  if (lens === 'pulse') return '¿Cómo te sientes hoy?';
  if (lens === 'forge') return '¿Qué quieres crear?';
  if (lens === 'echo') return '¿Retomamos algo?';
  if (lens === 'spark') return '¿Qué te apetece probar?';
  return '¿Qué te gustaría hacer?';
}

export function buildArrivalScene(
  signals: ArrivalSignals,
  options?: {
    lens?: ArrivalLens;
    host?: EntityProfile | null;
    excludeHostId?: string;
    recentHostIds?: readonly string[];
    recentLenses?: readonly ArrivalLens[];
    variant?: number;
    submode?: 'focus' | 'calm';
  },
): ArrivalScene {
  const variant = options?.variant ?? signals.now.getDate() + signals.now.getHours();
  const host =
    options?.host !== undefined
      ? options.host
      : pickNextHost(signals.entities, options?.excludeHostId, signals.now.getTime(), options?.recentHostIds);
  const lens = options?.lens ?? pickInitialLens(signals, options?.recentLenses ?? readRecentLenses());

  if (lens === 'heavy') {
    return {
      lens,
      mood: 'heavy',
      host,
      clip: hostClip(host, ['comfort', 'sit', 'idle']),
      line: '¿Qué te vendría bien?',
      doors: buildHeavyDoors(),
    };
  }

  if (options?.submode === 'focus') {
    return {
      lens: 'nudge',
      mood: 'bright',
      host,
      clip: hostClip(host, ['focus', 'happy', 'wave', 'idle']),
      line: '¿Por dónde empezamos?',
      doors: buildFocusDoors(signals),
    };
  }

  if (options?.submode === 'calm') {
    return {
      lens: 'nudge',
      mood: 'calm',
      host,
      clip: hostClip(host, ['curious', 'wave', 'idle']),
      line: '¿Qué te apetece hacer?',
      doors: [
        { id: 'write-today', label: signals.hasJournalToday ? 'Seguir escribiendo' : 'Escribir en el diario' },
        { id: 'forge-thought', label: 'Anotar una idea', hint: 'Abrir Pensamientos' },
        { id: 'draw-entity', label: 'Dibujar una entidad' },
      ],
    };
  }

  if (lens === 'pulse') {
    return {
      lens,
      mood: 'calm',
      host,
      clip: hostClip(host, ['wave', 'peek', 'idle']),
      line: pickLine('pulse'),
      doors: buildPulseDoors(),
    };
  }

  if (lens === 'forge') {
    return {
      lens,
      mood: 'bright',
      host,
      clip: hostClip(host, ['curious', 'happy', 'wave', 'idle']),
      line: pickLine('forge'),
      doors: buildForgeDoors(signals, variant),
    };
  }

  if (lens === 'echo') {
    return {
      lens,
      mood: 'calm',
      host,
      clip: hostClip(host, ['peek', 'curious', 'idle']),
      line: pickLine('echo'),
      doors: buildEchoDoors(signals),
    };
  }

  if (lens === 'spark') {
    return {
      lens,
      mood: 'calm',
      host,
      clip: hostClip(host, ['wave', 'curious', 'idle']),
      line: pickLine('spark'),
      doors: buildSparkDoors(signals),
    };
  }

  return {
    lens: 'nudge',
    mood: 'calm',
    host,
    clip: hostClip(host, ['wave', 'curious', 'idle']),
    line: pickLine('nudge'),
    doors: buildNudgeDoors(signals),
  };
}

export function shuffleArrivalScene(
  signals: ArrivalSignals,
  current: ArrivalScene,
  step: number,
  recentHostIds?: readonly string[],
): ArrivalScene {
  const cycle: ArrivalLens[] = isVaultEmpty(signals)
    ? ['spark', 'forge']
    : ['forge', 'nudge', 'echo'];
  const eligible = cycle.filter((lens) => {
    if (lens === 'echo') return Boolean(signals.suggestedThought || signals.duePlan);
    return true;
  });
  const currentIdx = eligible.indexOf(current.lens);
  const nextLens = eligible[(currentIdx + 1) % eligible.length] ?? 'forge';
  const nextHost = pickNextHost(signals.entities, current.host?.id, signals.now.getTime() + step * 1000, recentHostIds);

  return buildArrivalScene(signals, {
    lens: nextLens,
    host: nextHost,
    variant: step,
  });
}

export function directArrival(signals: ArrivalSignals, host: EntityProfile | null): ArrivalScene {
  const task = signals.nearbyTask;
  const habit = signals.pendingHabit;
  return {
    lens: 'pulse',
    mood: 'calm',
    host,
    clip: hostClip(host, ['wave', 'peek', 'idle']),
    line: '¿Qué te apetece hacer?',
    doors: [
      { id: 'write-today', label: signals.hasJournalToday ? 'Seguir escribiendo' : 'Escribir en el diario' },
      task ? buildFocusDoors(signals)[0] : { id: 'focus-tasks', label: 'Anotar un pendiente' },
      { id: 'gentle-step', label: habit ? 'Dar un paso pequeño' : 'Hacer una pausa',
        hint: habit && truncate(habit.minimalDefinition || habit.label, 48), targetId: habit?.id },
    ],
  };
}

export function arrivalPrompt(doors: readonly ArrivalDoor[], note: string) {
  const options = doors.map((door, index) => `${index + 1}. ${door.label}`).join('\n');
  return `Elige una opción para mí. Responde solo con su número.\n${options}\nAsí estoy ahora: ${note.trim()}`;
}

export function parseArrivalChoice(raw: string, count: number): number | null {
  if (count <= 0) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const matches = Array.from(trimmed.matchAll(/\b(\d+)\b/g))
    .map((m) => Number(m[1]))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= count);
  const unique = Array.from(new Set(matches));
  if (unique.length !== 1) return null;
  return unique[0] - 1;
}

function sanitizeShortText(raw: string, max: number): string {
  const cleaned = displayLine(raw)
    .replace(/^["'«“]+|["'»”]+$/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}✨]/gu, '')
    .trim();
  if (!cleaned) return '';
  return cleaned.length <= max ? cleaned : cleaned.slice(0, max - 1).trimEnd() + '…';
}

export function parseArrivalAiResponse(
  raw: string,
  allowedIds: readonly ArrivalActionId[],
): { line?: string; labels?: Partial<Record<ArrivalActionId, string>> } | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as {
      line?: unknown;
      labels?: Record<string, unknown>;
    };
    const line = typeof parsed.line === 'string' ? sanitizeShortText(parsed.line, 76) : undefined;
    const labels: Partial<Record<ArrivalActionId, string>> = {};
    if (parsed.labels && typeof parsed.labels === 'object') {
      const allowed = new Set<string>(allowedIds);
      for (const [key, value] of Object.entries(parsed.labels)) {
        if (!allowed.has(key) || typeof value !== 'string') continue;
        const clean = sanitizeShortText(value, 28);
        if (clean) labels[key as ArrivalActionId] = clean;
      }
    }
    if (!line && Object.keys(labels).length === 0) return null;
    return {
      ...(line ? { line } : {}),
      ...(Object.keys(labels).length > 0 ? { labels } : {}),
    };
  } catch {
    return null;
  }
}
