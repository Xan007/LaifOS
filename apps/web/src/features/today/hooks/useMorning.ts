import { createContext, useEffect, useRef, useState } from 'react';
import {
  MORNING_VOICE_ID, type MorningVoiceWeek, advanceMorning, mergeMorning, morningClosed, morningStartDaySchema, morningStartRecordId,
  morningStartSettingsSchema, seedMorningDay, sharedMorningId, type MorningAction, type MorningStartDay,
} from '@laifos/core';
import type { EntityProfile } from '@laifos/entities';
import { greetingFor } from '../morningGreetings';
import { useMorningVoice } from './useMorningVoice';
import { useVault } from '../../vault/VaultContext';
import { useNowMinutes } from '../../university/useNowMinutes';

export const MorningContext = createContext<(ReturnType<typeof useMorning> & { companion?: EntityProfile }) | null>(null);
export const defaultMorning = morningStartSettingsSchema.parse({});

export function useMorning(date: string, onToday: boolean) {
  const { settings, getRepo, agentRevision, sync } = useVault();
  const config = settings.morningStart ?? defaultMorning;
  const minutes = useNowMinutes();
  const [week, setWeek] = useState<MorningVoiceWeek>();
  const [record, setRecord] = useState<MorningStartDay | null>(null);
  const [session, setSession] = useState('');
  const [request, setRequest] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, reload] = useState(0);
  const writing = useRef(false);
  const day = record?.date === date ? record : null;
  const inWindow = config.enabled && minutes >= 300 && minutes < config.windowEndHour * 60;
  const available = config.enabled && day && !morningClosed(day);
  const open = !!available && session === date;
  const greeting = available && config.spokenGreeting
    ? day.note ? { text: day.note.text } : greetingFor(date, week)
    : undefined;
  const voice = useMorningVoice(date, greeting);
  const revision = agentRevision.morning_start;

  useEffect(() => {
    let current = true;
    if (!config.enabled) return;
    const repo = getRepo();
    const ids = [morningStartRecordId(date), sharedMorningId(date)];
    if (config.spokenGreeting) ids.push(MORNING_VOICE_ID);
    Promise.all(ids.map(id =>
      repo.get('morning_start', morningStartDaySchema, id),
    )).then(([local, shared, greetings]) => {
      if (!current) return;
      if (writing.current) return;
      const seed = local ?? seedMorningDay(date, config.steps, new Date().toISOString());
      setWeek(greetings?.voiceWeek);
      setRecord(mergeMorning(seed, shared ?? null));
      setError('');
    }).catch(() => {
      if (current) setError('No se pudo leer el arranque.');
    });
    return () => { current = false; };
  }, [date, config, getRepo, revision, retry]);

  const live = !!available && (open || (inWindow && onToday && !!day?.appliedRevision));
  useEffect(() => {
    if (!live || sync.provider === 'local') return;
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void sync.refreshIfStale()?.catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [live, sync.provider, sync.refreshIfStale]);

  async function act(action: MorningAction, expand = true) {
    if (!day || !available || writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      if (!day.startedAt && (action === 'start' || action === 'free')) voice.greet();
      const next = advanceMorning(day, action, new Date().toISOString());
      if (next === day) {
        if (expand && action === 'free') setSession(date);
        return;
      }
      await getRepo().put('morning_start', morningStartDaySchema, next, { updatedAt: next.updatedAt });
      setRecord(next);
      reload(n => n + 1);
      setSession(morningClosed(next) || !expand ? '' : date);
      setError('');
    } catch {
      setError('No se guardó el cambio. Inténtalo otra vez.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!config.enabled || (!day && error) || (day && morningClosed(day))) {
      setSession('');
      setRequest('');
    } else if (request === date && day) {
      setRequest('');
      if (day.freeUntil && Date.parse(day.freeUntil) <= Date.now()) void act('elapsed');
      else if (day.freeUntil) setSession(date);
      else void act(day.startedAt || config.guided ? 'start' : 'free');
    }
  }, [request, date, day, config.enabled, config.guided, error]);

  const deadline = available && day.freeUntil ? Date.parse(day.freeUntil) : null;
  useEffect(() => {
    if (deadline === null || busy || error) return;
    const finish = () => {
      if (Date.now() >= deadline) void act('elapsed');
    };
    const timeout = window.setTimeout(finish, Math.max(0, deadline - Date.now()));
    document.addEventListener('visibilitychange', finish);
    window.addEventListener('focus', finish);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', finish);
      window.removeEventListener('focus', finish);
    };
  }, [deadline, day, busy, error]);

  return {
    config, day, inWindow, open, busy, error, act, voice, week,
    repo: getRepo(),
    visible: !!available && inWindow,
    loading: config.enabled && !day && !error,
    retry: () => reload(n => n + 1),
    pause: () => setSession(''),
    expand: () => setSession(date),
    launch: () => setRequest(date),
  };
}
