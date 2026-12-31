import { useMemo, useState } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { motion } from 'motion/react';
import { recent, remember } from '../../lib/recentActivity';
import { Pencil, Play, Trash2 } from 'lucide-react';
import {
  TIMER_MODES,
  TIMER_MODE_LABELS_ES,
  computeTotalTimerSeconds,
  defaultPresetForMode,
  type SavedWorkoutTimer,
  type TimerMode,
  type TimerPresetConfig,
} from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { TimerStepperRow as StepperRow } from './TimerStepperRow';
import { TrainingSheet } from './TrainingSheet';

const TIMER_MODE_DESCRIPTIONS_ES: Record<TimerMode, string> = {
  intervals: 'Alterna bloques fijos de trabajo y descanso a tu medida.',
  tabata: '20 s de esfuerzo y 10 s de pausa durante 8 rondas.',
  emom: 'Empiezas un bloque al inicio de cada minuto y descansas lo que sobre.',
  amrap: 'Completa todas las rondas que puedas antes de llegar a 00:00.',
  stopwatch: 'Cuenta libre a tu ritmo sin intervalos fijos.',
};

export function TimerSetupSheet({
  savedTimers,
  onStart,
  onSaveTimer,
  onDeleteTimer,
  onClose,
}: {
  savedTimers: readonly SavedWorkoutTimer[];
  onStart: (config: TimerPresetConfig, title?: string) => void;
  onSaveTimer: (timer: SavedWorkoutTimer) => void;
  onDeleteTimer: (id: string) => void;
  onClose: () => void;
}) {
  const [last] = useState(() => recent('preset'));
  const [editing, setEditing] = useState<SavedWorkoutTimer>();
  const [config, setConfig] = useState<TimerPresetConfig>(() => last?.config ?? defaultPresetForMode('intervals'));
  const [name, setName] = useState(last?.title ?? '');
  const [labelsDraft, setLabelsDraft] = useState(config.roundLabels.join(', '));

  const totalSec = useMemo(() => computeTotalTimerSeconds(config), [config]);
  const totalMins = Math.floor(totalSec / 60);
  const totalRemSec = totalSec % 60;

  const setMode = (mode: TimerMode) => {
    triggerHaptic('selection');
    if (mode === config.mode) return;
    if (!editing && name === TIMER_MODE_LABELS_ES[config.mode]) setName('');
    setConfig(defaultPresetForMode(mode));
    setLabelsDraft('');
  };

  const buildFinalConfig = (): TimerPresetConfig => {
    const labels = labelsDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean).slice(0, 40).map(label => label.slice(0, 80));
    return { ...config, roundLabels: labels };
  };

  const handleSave = () => {
    const finalName = name.trim() || TIMER_MODE_LABELS_ES[config.mode];
    const now = new Date().toISOString();
    const preset = buildFinalConfig();
    onSaveTimer({
      id: editing?.id ?? crypto.randomUUID(),
      name: finalName,
      config: preset,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    });
    void remember('preset', { title: finalName, config: preset });
    onClose();
  };

  return (
    <TrainingSheet
      title={editing ? 'Editar temporizador' : 'Temporizador'}
      close={onClose}
      size="md"
      footer={(
        <div className="app-sheet-actions">
          <div className="app-sheet-actions-start flex items-baseline gap-1.5 text-sm text-[var(--ink-soft)]">
            <span>{config.mode === 'stopwatch' ? 'Libre' : 'Total'}</span>
            {config.mode !== 'stopwatch' && (
              <NumberFlowGroup>
                <span className="inline-flex items-baseline text-lg font-semibold tabular-nums text-[var(--ink)]">
                  <NumberFlow value={totalMins} format={{ minimumIntegerDigits: 2 }} />
                  <span>:</span>
                  <NumberFlow value={totalRemSec} format={{ minimumIntegerDigits: 2 }} />
                </span>
              </NumberFlowGroup>
            )}
          </div>
          <Button type="button" variant="quiet" onClick={handleSave}>
            {editing ? 'Actualizar' : 'Guardar'}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              onStart(buildFinalConfig(), name.trim() || TIMER_MODE_LABELS_ES[config.mode]);
              onClose();
            }}
          >
            Empezar
          </Button>
        </div>
      )}
    >
      <div className="training-scope space-y-4">
        <Input aria-label="Actividad" maxLength={80} value={name} onChange={e => setName(e.target.value)}
          placeholder="¿Qué vas a hacer?" className="w-full" />
        {savedTimers.length > 0 && (
          <details>
            <summary className="cursor-pointer py-3 text-sm">Guardados ({savedTimers.length})</summary>
            <div className="flex flex-col divide-y divide-[var(--line)]">
            {savedTimers.map((saved) => (
              <div
                key={saved.id}
                className="flex items-center gap-1 py-1 text-sm text-[var(--ink-soft)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    onStart(saved.config, saved.name);
                    onClose();
                  }}
                  className="tr-press inline-flex min-h-11 min-w-0 flex-1 cursor-pointer text-left [overflow-wrap:anywhere] items-center gap-1.5 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                >
                  <Play size={11} className="text-[var(--accent)]" />
                  {saved.name}
                </button>
                <button
                  type="button"
                  aria-label={'Editar ' + saved.name}
                  className="grid size-11 cursor-pointer place-items-center rounded-full hover:text-[var(--ink)]"
                  onClick={() => {
                    setEditing(saved);
                    setName(saved.name);
                    setConfig(saved.config);
                    setLabelsDraft(saved.config.roundLabels.join(', '));
                  }}
                ><Pencil size={13} /></button>
                <button
                  type="button"
                  aria-label={`Eliminar ${saved.name}`}
                  onClick={() => { if (editing?.id === saved.id) setEditing(undefined); onDeleteTimer(saved.id); }}
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--tr-muscle-pain)]"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            </div>
          </details>
        )}

        {/* 1-tap mode presets (5-column grid, zero text overflow on 360px+) */}
        <div className="relative grid grid-cols-5 rounded-full bg-[var(--bg-inset)] p-1 text-[11px] sm:text-xs">
          {TIMER_MODES.map((mode) => {
            const active = config.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setMode(mode)}
                aria-pressed={active}
                className={`relative z-10 cursor-pointer truncate rounded-full px-1 py-1.5 text-center font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="timer-mode-preset"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                {TIMER_MODE_LABELS_ES[mode]}
              </button>
            );
          })}
        </div>

        <p className="text-center text-xs leading-relaxed text-[var(--ink-soft)]">
          {TIMER_MODE_DESCRIPTIONS_ES[config.mode]}
        </p>

        {/* Mode-specific steppers */}
        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {config.mode !== 'stopwatch' && (
            <StepperRow
              label="Preparación"
              value={config.prepSeconds}
              step={5}
              max={60}
              onChange={(prepSeconds) => setConfig((c) => ({ ...c, prepSeconds }))}
            />
          )}
          {(config.mode === 'intervals' || config.mode === 'tabata' || config.mode === 'emom') && (
            <StepperRow
              label={config.mode === 'emom' ? 'Intervalo' : 'Trabajo'}
              value={config.workSeconds}
              step={config.mode === 'emom' ? 15 : 5}
              min={5}
              max={600}
              onChange={(workSeconds) => setConfig((c) => ({ ...c, workSeconds }))}
            />
          )}
          {(config.mode === 'intervals' || config.mode === 'tabata') && (
            <StepperRow
              label="Descanso"
              value={config.restSeconds}
              step={5}
              max={300}
              onChange={(restSeconds) => setConfig((c) => ({ ...c, restSeconds }))}
            />
          )}
          {(config.mode === 'intervals' || config.mode === 'tabata' || config.mode === 'emom') && (
            <StepperRow
              label="Rondas"
              value={config.rounds}
              unit=""
              step={1}
              min={1}
              max={60}
              onChange={(rounds) => setConfig((c) => ({ ...c, rounds }))}
            />
          )}
          {config.mode === 'amrap' && (
            <StepperRow
              label="Duración"
              value={config.amrapMinutes}
              unit=" min"
              step={1}
              min={1}
              max={90}
              onChange={(amrapMinutes) => setConfig((c) => ({ ...c, amrapMinutes }))}
            />
          )}
          {config.mode === 'stopwatch' && (
            <p className="py-5 text-center text-sm text-[var(--ink-soft)]">
              Cronómetro con parciales
            </p>
          )}
        </div>

        {(config.mode === 'intervals' || config.mode === 'tabata' || config.mode === 'emom') && (
          <details className="tr-disclosure">
            <summary className="cursor-pointer text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              Ciclos y nombres
            </summary>
            <div className="mt-2 space-y-2">
              <StepperRow
                label="Ciclos"
                value={config.cycles}
                unit=""
                step={1}
                min={1}
                max={10}
                onChange={(cycles) => setConfig((c) => ({ ...c, cycles }))}
              />
              {config.cycles > 1 && (
                <StepperRow
                  label="Pausa entre ciclos"
                  value={config.cycleRestSeconds}
                  step={15}
                  max={300}
                  onChange={(cycleRestSeconds) => setConfig((c) => ({ ...c, cycleRestSeconds }))}
                />
              )}
              <Input
                type="text"
                value={labelsDraft}
                onChange={(e) => setLabelsDraft(e.target.value)}
                placeholder="Flexiones, Sentadillas, Plancha"
                className="w-full rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </details>
        )}


      </div>
    </TrainingSheet>
  );
}
