import type { ClassSlot } from '@laifos/core';
import { WEEKDAYS_FULL } from './campusSchedule';

export function scheduleQuestion(classes: readonly ClassSlot[], question: string, rooms: boolean) {
  const rows = [...classes].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
    .map(slot => [WEEKDAYS_FULL[slot.day], slot.start + '–' + slot.end, slot.title, rooms && slot.room].filter(Boolean).join(' / '));
  return [question.trim(), 'Responde breve. Usa solo este horario semanal.', ...rows].join('\n');
}
