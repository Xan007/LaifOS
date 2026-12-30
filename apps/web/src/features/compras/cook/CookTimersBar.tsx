import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Pause, Play, Plus, RotateCcw, Timer, X } from 'lucide-react';
import {
  computeSmartExtendSeconds,
  formatShortDelta,
  formatTimerMs,
  remainingTimerMs,
  type CookTimer, type CookTrack, type RecipeStep, matchStepTrackId,
  type CookTimerReminder,
} from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { timing } from '../../../lib/motion';
import { Button, Input } from '../Controls';

const QUICK_PRESETS: ReadonlyArray<{ label: string; seconds: number }> = [
  { label: '30 s', seconds: 30 },
  { label: '1 min', seconds: 60 },
  { label: '3 min', seconds: 180 },
  { label: '5 min', seconds: 300 },
  { label: '10 min', seconds: 600 },
  { label: '15 min', seconds: 900 },
  { label: '30 min', seconds: 1800 },
  { label: '1 h', seconds: 3600 },
];

const QUICK_LABELS = ['Pasta', 'Arroz', 'Salsa', 'Horno', 'Reposo'] as const;

export function CookTimersBar({
  timers, steps, tracks, currentStepId, checkingStepId, jump,
  now,
  onToggle,
  onExtend,
  onRestart,
  onAdvanceRound,
  onRemove,
  onAddNew,
}: {
  timers: readonly CookTimer[];
  steps: readonly RecipeStep[];
  tracks: readonly CookTrack[];
  currentStepId?: string;
  checkingStepId?: string;
  jump: (id: string) => void;
  now: number;
  onToggle: (id: string) => void;
  onExtend: (id: string, deltaSeconds: number) => void;
  onRestart: (id: string) => void;
  onAdvanceRound?: (id: string) => void;
  onRemove: (id: string) => void;
  onAddNew: () => void;
}) {
  const reduced = useReducedMotion();
  const [expandedId, expand] = useState<string>();
  if (timers.length === 0) return null;

  return (
    <div className="cook-timers-tray" aria-label="Temporizadores activos">
      <AnimatePresence initial={false}>
        {timers.map((t) => {
          const remMs = remainingTimerMs(t, now);
          const done = t.pausedRemainingMs == null && remMs === 0;
          const expanded = expandedId === t.id;
          const step = steps.find((s) => s.id === t.stepId);
          const trackId = matchStepTrackId(t.track ?? step?.track, tracks);
          const sameTrack = trackId && timers.some((other) => other.id !== t.id &&
            matchStepTrackId(other.track ?? steps.find((s) => s.id === other.stepId)?.track, tracks) === trackId);
          const label = sameTrack ? t.label : tracks.find((x) => x.id === trackId)?.label || t.label;
          const canJump = step && currentStepId !== step.id;
          const checking = !!checkingStepId && checkingStepId === t.stepId;
          const paused = t.pausedRemainingMs != null;
          const labelText = formatTimerMs(remMs);
          const totalMs = t.totalMs ?? Math.max(remMs, 60_000);
          const progress = done ? 1 : Math.min(1, Math.max(0, 1 - remMs / totalMs));
          const smartDelta = computeSmartExtendSeconds(t);
          const smartDeltaText = formatShortDelta(smartDelta);
          const hasNextRound = Boolean(
            t.roundTotal && t.roundCurrent && t.roundCurrent < t.roundTotal,
          );
          const roundBadge =
            t.roundTotal && t.roundCurrent
              ? `${t.roundLabel ?? 'Lado'} ${t.roundCurrent}/${t.roundTotal}`
              : null;

          return (
            <motion.div
              key={t.id}
              layout="position"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              transition={timing.quick}
              className={`cook-timer-chip ${done ? 'is-done' : ''} ${paused ? 'is-paused' : ''}`}
              title={roundBadge || t.label}
            >
              <button type="button" className="cook-clock-name" title={t.label}
                onClick={() => canJump ? jump(step.id) : expand(expanded ? undefined : t.id)}>
                {label}
              </button>
              <button
                type="button"
                className="cook-timer-chip-main"
                aria-expanded={expanded}
                aria-label={`${t.label}, ${done ? 'tiempo cumplido' : labelText}. ${expanded ? 'Ocultar controles' : 'Ver controles'}`}
                onClick={() => expand(expanded ? undefined : t.id)}
              >
                <span className="cook-timer-chip-time" aria-label={done ? 'Listo' : labelText}>
                  {paused && <Pause size={12} />}
                  {done ? (hasNextRound ? 'Voltea' : 'Revisa') : labelText}
                  <ChevronDown size={13} aria-hidden />
                </span>
              </button>
              {(expanded || (done && (!checking || hasNextRound))) && <div className="cook-timer-chip-actions">
                {done && !hasNextRound && !expanded ? (
                  <button type="button" className="cook-timer-mini is-done-ack"
                    aria-label={`Confirmar ${t.label}`} onClick={() => onRemove(t.id)}>
                    <Check size={15} />
                  </button>
                ) : (<>
                {done ? (
                  hasNextRound && onAdvanceRound ? (
                    <button
                      type="button"
                      className="cook-timer-mini cook-timer-plus is-done-ack"
                      title={`Iniciar ${t.roundLabel ?? 'Lado'} ${(t.roundCurrent ?? 1) + 1}`}
                      onClick={() => onAdvanceRound(t.id)}
                    >
                      {t.roundLabel ?? 'Lado'} {(t.roundCurrent ?? 1) + 1}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cook-timer-mini"
                      title="Repetir mismo tiempo"
                      aria-label={`Repetir ${t.label}`}
                      onClick={() => onRestart(t.id)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    className="cook-timer-mini"
                    aria-label={paused ? `Reanudar ${t.label}` : `Pausar ${t.label}`}
                    onClick={() => onToggle(t.id)}
                  >
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                )}
                {expanded && <>
                <button
                  type="button"
                  className="cook-timer-mini cook-timer-plus"
                  aria-label={`Sumar ${smartDeltaText} a ${t.label}`}
                  onClick={() => onExtend(t.id, smartDelta)}
                >
                  {smartDeltaText}
                </button>
                <button
                  type="button"
                  className={`cook-timer-mini ${done && !hasNextRound ? 'is-done-ack' : ''}`}
                  aria-label={done && !hasNextRound ? `Confirmar ${t.label}` : `Quitar ${t.label}`}
                  onClick={() => onRemove(t.id)}
                >
                  {done && !hasNextRound ? <Check size={13} /> : <X size={13} />}
                </button>
                </>}
                </>)}
              </div>}
              <span className="cook-timer-chip-bar" style={{ transform: `scaleX(${progress})` }} aria-hidden />
            </motion.div>
          );
        })}
      </AnimatePresence>
      {expandedId && timers.some((timer) => timer.id === expandedId) && <button
        type="button"
        className="cook-timer-add-chip"
        aria-label="Agregar otro temporizador"
        onClick={onAddNew}
      >
        <Plus size={15} />
      </button>}
    </div>
  );
}

export function CustomTimerSheet({
  defaultLabel,
  defaultTrack,
  onStart,
  close,
}: {
  defaultLabel: string;
  defaultTrack?: string;
  onStart: (
    label: string,
    seconds: number,
    stepId?: string,
    extra?: { track?: string; reminders?: CookTimerReminder[] },
  ) => void;
  close: () => void;
}) {
  const [label, setLabel] = useState(defaultLabel);
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('');
  const [halfwayNote, setHalfwayNote] = useState('');

  const totalSeconds =
    (Math.max(0, Number(hours) || 0) * 3600) +
    (Math.max(0, Number(minutes) || 0) * 60) +
    Math.max(0, Number(seconds) || 0);

  function launch(sec: number) {
    if (sec <= 0) return;
    const cleanNote = halfwayNote.trim();
    const reminders: CookTimerReminder[] | undefined =
      cleanNote && sec >= 20
        ? [
            {
              id: `half-${Date.now()}`,
              atElapsedMs: Math.round((sec * 1000) / 2),
              message: cleanNote,
              speak: true,
              fired: false,
            },
          ]
        : undefined;
    onStart(label.trim() || 'Temporizador', sec, undefined, {
      track: defaultTrack,
      reminders,
    });
    close();
  }

  return (
    <BottomSheet title="Nuevo temporizador" close={close}>
      <div className="market custom-timer-sheet">
        <Input
          placeholder="Etiqueta (ej. Pasta, Salsa, Horno)"
          maxLength={40}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="custom-timer-labels" aria-label="Etiquetas rápidas">
          {QUICK_LABELS.map((item) => (
            <button
              key={item}
              type="button"
              className={`custom-timer-label-chip ${label.trim().toLowerCase() === item.toLowerCase() ? 'is-active' : ''}`}
              onClick={() => setLabel(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="custom-timer-presets">
          {QUICK_PRESETS.map((p) => (
            <Button key={p.label} className="custom-timer-preset" onClick={() => launch(p.seconds)}>
              <Timer size={13} />
              {p.label}
            </Button>
          ))}
        </div>
        <div className="custom-timer-fields">
          <label>
            Horas
            <Input
              inputMode="numeric"
              placeholder="0"
              maxLength={2}
              value={hours}
              onChange={(e) => setHours(e.target.value.replace(/[^\d]/g, ''))}
            />
          </label>
          <label>
            Minutos
            <Input
              inputMode="numeric"
              placeholder="0"
              maxLength={3}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/[^\d]/g, ''))}
            />
          </label>
          <label>
            Segundos
            <Input
              inputMode="numeric"
              placeholder="0"
              maxLength={2}
              value={seconds}
              onChange={(e) => setSeconds(e.target.value.replace(/[^\d]/g, ''))}
            />
          </label>
        </div>
        <Input
          placeholder="Aviso a la mitad (opcional, ej. Revuelve o voltea)"
          maxLength={120}
          value={halfwayNote}
          onChange={(e) => setHalfwayNote(e.target.value)}
        />
        <Button variant="primary" disabled={totalSeconds <= 0} onClick={() => launch(totalSeconds)}>
          Iniciar temporizador
        </Button>
      </div>
    </BottomSheet>
  );
}
