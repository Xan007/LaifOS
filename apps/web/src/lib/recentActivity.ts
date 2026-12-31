import { isDemo } from './isDemo';
import { decryptPayload, encryptPayload, type AeadEnvelope } from '@laifos/crypto';
import type { TrainingDraft } from '../features/training/trainingDrafts';
import { type TimerPresetConfig, type TimerState } from '@laifos/core';
import type { NavSectionId } from '../features/shell/navigation';
import type { TrainingSidebarSection } from '../features/training/TrainingSidebar';

interface Location {
  view: NavSectionId;
  journalSubView: 'entries' | 'thoughts' | 'map';
  plansSubView: 'plans' | 'pending' | 'shopping';
  habitsSubView: 'trees' | 'training';
  trainingSection: TrainingSidebarSection;
}
interface Preset { title: string; config: TimerPresetConfig }
interface Activity {
  location: Location;
  routine: string;
  training: TrainingDraft[];
  preset: Preset;
  timer: Preset & { startedAt: string; clock: Omit<TimerState, 'timeline' | 'config'> };
}
type Slot = keyof Activity;
const hour = 3600000;
const expiry = { location: 48 * hour, routine: 48 * hour, timer: Infinity, training: Infinity, preset: Infinity };
const slots = Object.keys(expiry) as Slot[];
type Entry = { saved: number; value: Activity[Slot] };
function session(key: CryptoKey, id: string) {
  return { key, prefix: 'laifos.resume.v1.' + id + '.', entries: new Map<Slot, Entry>() };
}
const demoEntries = new Map<Slot, Entry>();
const pending = new Map<string, Promise<void>>();
let active: ReturnType<typeof session> | undefined;

export function forgetActivity() {
  active = undefined;
}

export async function openActivity(key: CryptoKey, id: string, signal: AbortSignal) {
  const next = session(key, id);
  await Promise.all(slots.map(async slot => {
    const name = next.prefix + slot;
    try {
      await pending.get(name)?.catch(() => undefined);
      const raw = localStorage.getItem(name);
      if (!raw) return;
      const bytes = await decryptPayload(key, JSON.parse(raw) as AeadEnvelope, name);
      const entry: Entry = JSON.parse(new TextDecoder().decode(bytes));
      if (Date.now() - entry.saved < expiry[slot]) next.entries.set(slot, entry);
      else localStorage.removeItem(name);
    } catch { /* A damaged local draft must never block unlocking. */ }
  }));
  if (!signal.aborted) active = next;
}

export function recent<K extends Slot>(slot: K): Activity[K] | undefined {
  const entry = (isDemo ? demoEntries : active?.entries)?.get(slot);
  if (!entry || Date.now() - entry.saved >= expiry[slot]) return;
  return entry.value as Activity[K];
}

export async function remember<K extends Slot>(slot: K, value?: Activity[K]) {
  if (isDemo) {
    if (value === undefined) demoEntries.delete(slot);
    else demoEntries.set(slot, { saved: Date.now(), value });
    return;
  }
  const current = active;
  if (!current) return;
  const name = current.prefix + slot;
  try {
    if (value === undefined) {
      current.entries.delete(slot);
      localStorage.removeItem(name);
      return;
    }
    const entry = { saved: Date.now(), value };
    current.entries.set(slot, entry);
    const bytes = new TextEncoder().encode(JSON.stringify(entry));
    const write = encryptPayload(current.key, bytes, name).then(encrypted => {
      if (current.entries.get(slot) === entry) localStorage.setItem(name, JSON.stringify(encrypted));
    });
    pending.set(name, write);
    try { await write; }
    finally { if (pending.get(name) === write) pending.delete(name); }
  } catch { /* Keep the in-memory copy if storage is unavailable. */ }
}
