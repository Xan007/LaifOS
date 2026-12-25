import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { TimerStepperRow as StepperRow } from './TimerStepperRow';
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
import { RollingNumber } from '../../components/ui/RollingNumber';
import { SPRING_TACTILE } from '../../lib/motion';
import { TrainingSheet } from './TrainingSheet';

function formatTotal(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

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
  const [config, setConfig] = useState<TimerPresetConfig>(() => defaultPresetForMode('intervals'));
  const [name, setName] = useState('');
  const [labelsDraft, setLabelsDraft] = useState('');
  const [savingOpen, setSavingOpen] = useState(false);

  const totalSec = useMemo(() => computeTotalTimerSeconds(config), [config]);

  const setMode = (mode: TimerMode) => {
    setConfig(defaultPresetForMode(mode));
    setLabelsDraft('');
  };

  const applySaved = (saved: SavedWorkoutTimer) => {
    setConfig(saved.config);
    setName(saved.name);
    setLabelsDraft(saved.config.roundLabels.join(', '));
  };

  const buildFinalConfig = (): TimerPresetConfig => {
    const labels = labelsDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return { ...config, roundLabels: labels };
  };

  const handleSave = () => {
    const finalName = name.trim() || TIMER_MODE_LABELS_ES[config.mode];
    const now = new Date().toISOString();
    onSaveTimer({
      id: crypto.randomUUID(),
      name: finalName,
      config: buildFinalConfig(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setSavingOpen(false);
  };

  return (
    <TrainingSheet title="Timer Plus" close={onClose} size="md">
      <div className="training-scope space-y-5">
        {savedTimers.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {savedTimers.map((saved) => (
              <div
                key={saved.id}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] py-1 pr-1.5 pl-3 text-xs text-[var(--ink-soft)]"
              >
                <button
                  type="button"
                  onClick={() => applySaved(saved)}
                  className="cursor-pointer font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                >
                  {saved.name}
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar ${saved.name}`}
                  onClick={() => onDeleteTimer(saved.id)}
                  className="grid size-5 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--tr-muscle-pain)]"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 1-tap mode presets */}
        <div className="relative flex flex-wrap gap-1 rounded-full bg-[var(--bg-inset)] p-1 text-xs">
          {TIMER_MODES.map((mode) => {
            const active = config.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setMode(mode)}
                aria-pressed={active}
                className={`relative z-10 flex-1 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 font-medium transition-colors ${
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
              label={config.mode === 'emom' ? 'Cada intervalo' : 'Trabajo'}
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
            <p className="py-4 text-center text-sm text-[var(--ink-soft)]">
              Cuenta hacia arriba con botón de parciales.
            </p>
          )}
        </div>

        {(config.mode === 'intervals' || config.mode === 'tabata' || config.mode === 'emom') && (
          <details>
            <summary className="cursor-pointer text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              + Ciclos y nombres de rondas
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
                placeholder="Ej. Flexiones, Sentadillas, Plancha"
                className="w-full rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </details>
        )}

        {savingOpen && (
          <div className="flex gap-2">
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre para guardar (ej. Tabata Core)"
              className="min-w-0 flex-1 rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)]"
            />
            <Button type="button" variant="primary" onClick={handleSave} className="whitespace-nowrap px-4">
              OK
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-baseline gap-1.5 text-sm text-[var(--ink-soft)]">
            <span>{config.mode === 'stopwatch' ? 'Libre' : 'Total'}</span>
            {config.mode !== 'stopwatch' && (
              <RollingNumber value={formatTotal(totalSec)} className="text-lg font-semibold text-[var(--ink)]" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="quiet" onClick={() => setSavingOpen((v) => !v)}>
              Guardar
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                onStart(buildFinalConfig(), name.trim() || TIMER_MODE_LABELS_ES[config.mode]);
                onClose();
              }}
              className="min-h-10 whitespace-nowrap px-5 text-sm font-medium"
            >
              Empezar
            </Button>
          </div>
        </div>
      </div>
    </TrainingSheet>
  );
}
