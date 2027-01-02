import { useMemo, useEffect, useState } from 'react';
import { EncryptedRepo, IndexedDbVaultAdapter, habitSchema, habitLogSchema } from '@laifos/core';
import { useHabitStore } from '../../vault/hooks/useVaultHabits';
import { INITIAL_HABITS } from '../../habits/mocks/habits';
import { civil } from '../../schedule/calendar';

// Disposable lab data survives a reload in this tab. Never open the personal vault.
async function openLab() {
  const session = sessionStorage.getItem('habit-lab');
  const id = session ?? crypto.randomUUID();
  const bytes = session ? Uint8Array.from(atob(sessionStorage.getItem(id)!), c => c.charCodeAt(0))
    : crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const repo = new EncryptedRepo(new IndexedDbVaultAdapter('habit-lab-' + id), () => key);
  if (session) return repo;
  const updatedAt = new Date().toISOString();
  for (const [order, h] of INITIAL_HABITS.entries()) {
    await repo.put('habit', habitSchema, {
      id: h.id, name: h.label, type: h.kind, schedule: h.rhythm, daysOfWeek: h.days,
      positiveLabel: h.positiveLabel, negativeLabel: h.negativeLabel, reminderTime: h.reminder,
      successDefinition: h.successDefinition, minimalDefinition: h.minimalDefinition,
      contextNote: h.contextNote, whyWant: h.whyWant, whyAvoid: h.whyAvoid,
      species: h.species, fullLeafHue: h.fullLeafHue, minimalLeafHue: h.minimalLeafHue,
      generations: h.generations, roots: h.roots,
      weeklyTarget: h.weeklyTarget, pausedWeekStart: h.pausedWeekStart,
      linkedTraining: h.linkedTraining, burnedLeaves: h.burnedLeaves,
      lastQuotaCheckWeek: h.lastQuotaCheckWeek,
      pinnedToToday: h.pinnedInHoy, paused: h.paused, order, createdAt: updatedAt, updatedAt,
    });
    for (const [day, marks] of Object.entries(h.log)) {
      const date = civil(new Date(day));
      await repo.put('habit_log', habitLogSchema, {
        id: 'hlog-' + h.id + '-' + date, habitId: h.id, date, updatedAt,
        positiveCount: Number(marks.some(m => m !== 'neg')),
        negativeCount: Number(marks.includes('neg')),
        leafType: marks.includes('minimal') ? 'minimal' : 'full',
      });
    }
  }
  sessionStorage.setItem(id, btoa(String.fromCharCode(...bytes)));
  sessionStorage.setItem('habit-lab', id);
  return repo;
}

let lab: Promise<EncryptedRepo> | undefined;
export function useHabits() {
  const [repo, setRepo] = useState<EncryptedRepo>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    lab ??= openLab();
    lab.then(value => { if (active) setRepo(value); }, () => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const getRepo = useMemo(() => repo && (() => repo), [repo]);
  const state = useHabitStore(getRepo);
  return { ...state, loadFailed: error || state.loadFailed };
}
