import { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Lock, MoreHorizontal } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { WorkoutExecutionStyle } from '@laifos/core';
import { Popover } from '../../components/ui/Popover';
import { SPRING_TACTILE } from '../../lib/motion';

const MODE_OPTIONS: ReadonlyArray<{
  id: WorkoutExecutionStyle;
  label: string;
  hint: string;
}> = [
  { id: 'sets', label: 'Uno a uno', hint: 'Todas las series de un ejercicio' },
  { id: 'circuit', label: 'Rotando', hint: '1 serie por ejercicio en vueltas' },
];

export function ActiveWorkoutHeader({
  progress,
  audioLabel,
  manualWake,
  executionStyle,
  showAllSets,
  canShowAllSets = false,
  vaultLocked = false,
  canRemoveCurrent = false,
  onExit,
  onToggleAudio,
  onToggleWake,
  onSelectExecutionStyle,
  onToggleShowAllSets,
  onAddSet,
  onAddExercise,
  onRemoveCurrent,
}: {
  progress: number;
  audioLabel: string;
  manualWake: boolean;
  executionStyle: WorkoutExecutionStyle;
  showAllSets: boolean;
  canShowAllSets?: boolean;
  vaultLocked?: boolean;
  canRemoveCurrent?: boolean;
  onExit: () => void;
  onToggleAudio: () => void;
  onToggleWake: () => void;
  onSelectExecutionStyle: (next: WorkoutExecutionStyle) => void;
  onToggleShowAllSets: () => void;
  onAddSet?: () => void;
  onAddExercise?: () => void;
  onRemoveCurrent?: () => void;
}) {
  const reduced = useReducedMotion();
  const [modeOpen, setModeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const modeLabel = executionStyle === 'circuit' ? 'Rotando' : 'Uno a uno';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={onExit}
            className="tr-press inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <ArrowLeft size={14} /> Salir
          </button>
          {vaultLocked && (
            <span
              aria-label="Bóveda bloqueada"
              title="Bóveda bloqueada: diario y datos privados protegidos"
              className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--accent)]"
            >
              <Lock size={11} aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            aria-label="Modo de ejecución"
            aria-expanded={modeOpen}
            onClick={() => {
              setMenuOpen(false);
              setModeOpen((o) => !o);
            }}
            className="tr-press inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <span>{modeLabel}</span>
            <ChevronDown
              size={13}
              className={`text-[var(--ink-soft)] transition-transform ${modeOpen ? 'rotate-180' : ''}`}
            />
          </button>
          <Popover open={modeOpen} onClose={() => setModeOpen(false)} label="Modo de esta sesión">
            <div className="flex min-w-56 flex-col gap-0.5 text-xs">
              {MODE_OPTIONS.map((opt) => {
                const active = executionStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setModeOpen(false);
                      onSelectExecutionStyle(opt.id);
                    }}
                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                      active ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="space-y-0.5">
                      <span className="block font-medium text-[var(--ink)]">{opt.label}</span>
                      <span className="block text-[11px] text-[var(--ink-faint)]">{opt.hint}</span>
                    </span>
                    {active && <Check size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          </Popover>
        </div>

        <div className="relative">
          <button
            type="button"
            aria-label="Más opciones de la sesión"
            aria-expanded={menuOpen}
            onClick={() => {
              setModeOpen(false);
              setMenuOpen((o) => !o);
            }}
            className="tr-press grid size-9 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <MoreHorizontal size={16} />
          </button>
          <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones de la sesión">
            <div className="flex min-w-52 flex-col gap-0.5 text-xs">
              <button
                type="button"
                onClick={onToggleAudio}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <span>Sonido</span>
                <span className="text-[11px] text-[var(--ink-faint)]">{audioLabel}</span>
              </button>
              <button
                type="button"
                aria-pressed={manualWake}
                onClick={onToggleWake}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <span>Pantalla fija</span>
                <span className="text-[11px] text-[var(--ink-faint)]">{manualWake ? 'Activa' : 'No'}</span>
              </button>
              {canShowAllSets && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleShowAllSets();
                  }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  {showAllSets ? 'Solo actual' : 'Todas las series'}
                </button>
              )}
              {onAddSet && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddSet();
                  }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  + Añadir serie
                </button>
              )}
              {!vaultLocked && onAddExercise && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddExercise();
                  }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  + Ejercicio
                </button>
              )}
              {canRemoveCurrent && onRemoveCurrent && (
                <>
                  <div className="my-1 border-t border-[var(--line)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemoveCurrent();
                    }}
                    className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--tr-muscle-pain)] hover:bg-[var(--bg-inset)]"
                  >
                    Quitar
                  </button>
                </>
              )}
            </div>
          </Popover>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <motion.div
          className="h-full origin-left rounded-full bg-[var(--accent)]"
          initial={false}
          animate={{ scaleX: progress }}
          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
        />
      </div>
    </div>
  );
}
