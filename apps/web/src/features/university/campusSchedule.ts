import type { AcademicTerm, ClassSlot } from '@laifos/core';
import { shift, shortDate, weekday } from '../schedule/calendar';

export const WEEKDAYS_FULL = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

const SUBJECT_HUES = [148, 32, 78, 245, 310, 188, 18, 275] as const;

export function toMinutes(hm: string): number {
  const [h = '0', m = '0'] = hm.split(':');
  return Math.max(0, Math.min(23 * 60 + 59, Number(h) * 60 + Number(m)));
}

export function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatMinutesCompact(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  if (safe < 60) return `${safe} min`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatDurationUntil(minutes: number): string {
  return `En ${formatMinutesCompact(minutes)}`;
}

export function formatRemaining(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  const verb = safe >= 60 && safe < 120 ? 'Queda' : 'Quedan';
  return `${verb} ${formatMinutesCompact(safe)}`;
}

export interface CurrentClassInfo {
  slot: ClassSlot;
  remainingMinutes: number;
  progress: number;
}

export interface NextTodayInfo {
  slot: ClassSlot;
  startsInMinutes: number;
}

export interface NextUpcomingInfo {
  slot: ClassSlot;
  dayOffset: number;
  dayLabel: string;
}

export interface LiveSchedule {
  status: 'empty' | 'now' | 'next' | 'done-today';
  todayDay: number;
  todayClasses: ClassSlot[];
  current: CurrentClassInfo | null;
  nextToday: NextTodayInfo | null;
  nextUpcoming: NextUpcomingInfo | null;
}

function sortByTime(a: ClassSlot, b: ClassSlot): number {
  return a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title);
}

export function getLiveSchedule(
  classes: readonly ClassSlot[],
  today: string,
  nowMin: number,
  term?: AcademicTerm,
): LiveSchedule {
  const todayDay = weekday(today);
  const todayClasses = term && (today < term.start || today > term.end) ? [] : classes.filter((slot) => slot.day === todayDay).sort(sortByTime);

  if (classes.length === 0) {
    return {
      status: 'empty',
      todayDay,
      todayClasses: [],
      current: null,
      nextToday: null,
      nextUpcoming: null,
    };
  }

  let current: CurrentClassInfo | null = null;
  let nextToday: NextTodayInfo | null = null;

  for (const slot of todayClasses) {
    const startMin = toMinutes(slot.start);
    const endMin = toMinutes(slot.end);
    if (!current && startMin <= nowMin && nowMin < endMin) {
      const span = Math.max(1, endMin - startMin);
      current = {
        slot,
        remainingMinutes: endMin - nowMin,
        progress: Math.min(100, Math.max(0, ((nowMin - startMin) / span) * 100)),
      };
    } else if (!nextToday && startMin > nowMin) {
      nextToday = {
        slot,
        startsInMinutes: startMin - nowMin,
      };
    }
  }

  if (current) {
    return { status: 'now', todayDay, todayClasses, current, nextToday, nextUpcoming: null };
  }

  if (nextToday) {
    return { status: 'next', todayDay, todayClasses, current: null, nextToday, nextUpcoming: null };
  }

  let nextUpcoming: NextUpcomingInfo | null = null;
  const first = term && term.start > today ? (Date.parse(term.start) - Date.parse(today)) / 86400000 : 1;
  for (let offset = first; offset < first + 7; offset += 1) {
    if (term && shift(today, offset) > term.end) break;
    const day = (todayDay + offset) % 7;
    const candidate = classes.filter((slot) => slot.day === day).sort(sortByTime)[0];
    if (candidate) {
      nextUpcoming = {
        slot: candidate,
        dayOffset: offset,
        dayLabel: offset === 1 ? 'Mañana' : offset > 7 ? shortDate(shift(today, offset), today) : WEEKDAYS_FULL[day]!,
      };
      break;
    }
  }

  return {
    status: 'done-today',
    todayDay,
    todayClasses,
    current: null,
    nextToday: null,
    nextUpcoming,
  };
}

export function subjectHue(title: string): number {
  const clean = title.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_HUES[((hash ^ (hash >>> 5)) >>> 0) % SUBJECT_HUES.length]!;
}

export interface PackedSlot {
  slot: ClassSlot;
  col: number;
  cols: number;
}

export function layoutDayOverlaps(slots: readonly ClassSlot[]): PackedSlot[] {
  const sorted = [...slots].sort(sortByTime);
  if (sorted.length === 0) return [];

  const results: PackedSlot[] = [];
  let cluster: { slot: ClassSlot; col: number; endMin: number }[] = [];
  let clusterMaxEnd = -1;
  let colEnds: number[] = [];

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const cols = Math.max(1, colEnds.length);
    for (const item of cluster) {
      results.push({ slot: item.slot, col: item.col, cols });
    }
    cluster = [];
    colEnds = [];
    clusterMaxEnd = -1;
  };

  for (const slot of sorted) {
    const startMin = toMinutes(slot.start);
    const endMin = toMinutes(slot.end);

    if (cluster.length > 0 && startMin >= clusterMaxEnd) {
      flushCluster();
    }

    let assignedCol = colEnds.findIndex((end) => end <= startMin);
    if (assignedCol === -1) {
      assignedCol = colEnds.length;
      colEnds.push(endMin);
    } else {
      colEnds[assignedCol] = endMin;
    }

    cluster.push({ slot, col: assignedCol, endMin });
    clusterMaxEnd = Math.max(clusterMaxEnd, endMin);
  }

  flushCluster();
  return results;
}

export function computeGridHours(classes: readonly ClassSlot[]): { startHour: number; endHour: number } {
  if (classes.length === 0) return { startHour: 7, endHour: 19 };

  let earliest = 23;
  let latest = 0;

  for (const slot of classes) {
    const startH = Math.floor(toMinutes(slot.start) / 60);
    const endMin = toMinutes(slot.end);
    const endH = Math.ceil(endMin / 60);
    if (startH < earliest) earliest = startH;
    if (endH > latest) latest = endH;
  }

  let startHour = Math.max(6, earliest);
  let endHour = Math.min(22, Math.max(latest, startHour + 6));
  if (endHour - startHour < 6) {
    startHour = Math.max(6, endHour - 6);
  }
  return { startHour, endHour };
}

export function normalizeCampusUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}
