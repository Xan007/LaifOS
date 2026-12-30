import { MorningClock } from './MorningClock';
import { useContext, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Volume2, VolumeX, X } from 'lucide-react';
import { resolveActiveMorningSteps, selectMorningLine, type AcademicTerm, type Campus } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';
import { springs } from '../../lib/motion';
import { getLiveSchedule } from '../university/campusSchedule';
import type { Habit } from '../habits/types';
import { local, shift } from '../schedule/calendar';
import { ArrivalHost } from './arrival/ArrivalHost';
import { MorningContext } from './hooks/useMorning';

export function MorningInvite({ phrase, campus, term, habits }: {
  habits: Habit[];
  phrase?: string | null; campus?: Campus; term?: AcademicTerm;
}) {
  const state = useContext(MorningContext);
  const invite = useRef<HTMLElement>(null);
  const automatic = state?.visible && (!state.config.guided || state.config.spokenGreeting) && !state.day?.startedAt && !state.busy && !state.error;
  useEffect(() => {
    const node = invite.current;
    if (!node || !automatic || !state) return;
    let showing = false;
    const begin = () => {
      if (!showing || document.hidden) return;
      if (state.config.guided) state.voice.greet();
      else void state.act('free', false);
    };
    const observer = new IntersectionObserver(([entry]) => {
      showing = entry.isIntersecting;
      begin();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', begin);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', begin);
    };
  }, [automatic, state]);
  if (!state) return null;
  const { day, act, busy, error, retry } = state;
  if (!day) return error ? <Button variant="quiet" onClick={retry}>{error} Reintentar</Button> : null;
  const firstClass = getLiveSchedule(campus?.classes ?? [], day.date, 0, term).todayClasses[0];
  const yesterday = local(shift(day.date, -1)).toDateString();
  const leaf = habits.find(h => !h.paused && h.log[yesterday]?.some(mark => mark !== 'neg'));
  const line = selectMorningLine({
    date: day.date, note: day.note, phrases: phrase ? [phrase] : [], firstClass,
    weekLine: leaf ? `Ayer creció una hoja en «${leaf.label}».` : undefined,
  });
  const guided = state.config.guided || day.startedAt;
  return (
    <section ref={invite} aria-label="Arranque de mañana" className="flex items-center gap-2 border-b border-[var(--line)] py-4">
      <div className="min-w-0 flex-1">
        <p className="text-balance font-['Newsreader'] text-xl leading-tight wrap-anywhere sm:text-2xl">
          {state.voice.text ?? (line.kind === 'fallback' ? 'Buenos días.' : line.text)}
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
      <VoiceButton />
      <Button variant="quiet" className="inline-flex min-h-11 shrink-0 items-center"
        aria-label={day.freeUntil ? 'Ampliar temporizador' : undefined}
        disabled={busy} onClick={() => day.freeUntil ? state.expand() : void act(guided ? 'start' : 'free')}>
        {day.freeUntil ? <MorningClock until={day.freeUntil} /> : day.startedAt ? 'Seguir' : guided ? 'Empezar' : '2 min'}
      </Button>
      <Button variant="close" className="size-11" disabled={busy} aria-label="Descartar por hoy"
        title="Descartar por hoy" onClick={() => void act('dismiss')}><X size={18} /></Button>
    </section>
  );
}

function VoiceButton() {
  const voice = useContext(MorningContext)?.voice;
  if (!voice?.text) return null;
  const label = voice.playing ? 'Silenciar saludo' : 'Escuchar saludo';
  return (
    <Button variant="close" className="size-11" aria-label={label}
      title={voice.unavailable ? 'Voz no disponible. Toca para reintentar.' : label}
      onClick={() => voice.playing ? voice.stop() : void voice.play()}>
      {voice.playing || voice.unavailable ? <VolumeX size={18} /> : <Volume2 size={18} />}
    </Button>
  );
}

export function MorningFocus() {
  const state = useContext(MorningContext);
  const reduced = useReducedMotion();
  const pause = state?.pause;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"],dialog[open]')) pause?.(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pause]);
  if (!state?.day) return null;
  const { day, busy, act, error } = state;
  if (day.freeUntil) return (
    <section aria-label="Dos minutos libres" className="relative mx-auto flex min-h-[75svh] w-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <Button variant="close" className="absolute top-0 right-2 size-11" aria-label="Volver a Hoy" onClick={pause}>
        <X size={20} />
      </Button>
      <div className="flex flex-col items-center gap-5 [&_.arrival-host-name]:hidden">
        <ArrivalHost host={state.companion ?? null} repo={state.repo} clip="idle" />
        <MorningClock until={day.freeUntil} large />
        <VoiceButton />
      </div>
      {error && <Button variant="quiet" onClick={state.retry}>{error} Reintentar</Button>}
    </section>
  );
  const steps = resolveActiveMorningSteps(day.steps, day.mode);
  const index = steps.findIndex(step => step.status === 'pending');
  const current = steps[index];
  if (!current) return null;
  return (
    <section aria-label="Arranque" className="relative mx-auto flex min-h-[75svh] w-full max-w-xl flex-col items-center justify-center gap-6 px-5 py-16 text-center">
      <Button variant="close" className="absolute top-0 right-2 size-11" aria-label="Pausar arranque"
        onClick={pause}><X size={20} /></Button>
      <div className="absolute top-0 left-2"><VoiceButton /></div>
      <ArrivalHost host={state.companion ?? null} repo={state.repo} clip={index ? 'happy' : 'wave'} />
      <div aria-live="polite" aria-atomic="true">
        <p className="mb-3 text-sm text-[var(--ink-soft)]">{index + 1} de {steps.length}</p>
        <motion.h1 key={current.id} initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }} transition={springs.snappy}
          className="text-balance font-['Newsreader'] text-4xl leading-tight wrap-anywhere sm:text-5xl">
          {current.label}
        </motion.h1>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="quiet" className="min-h-12 px-5" disabled={busy} onClick={() => void act('skip')}>Después</Button>
        <Button variant="primary" autoFocus className="inline-flex min-h-[48px] items-center gap-2 px-7"
          disabled={busy} onClick={() => { triggerHaptic(); void act('done'); }}><Check size={18} /> Hecho</Button>
      </div>
      {day.mode === 'normal' && (
        <Button variant="quiet" className="min-h-11" disabled={busy} onClick={() => void act('free')}>Hoy solo 2 min</Button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
