import { useState } from 'react';
import { ArrowLeft, Lock, MoreHorizontal, Sun, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { WorkoutExecutionStyle } from '@laifos/core';
import { Popover } from '../../components/ui/Popover';
import { SPRING_TACTILE } from '../../lib/motion';
import type { WorkoutAudioMode } from '../../lib/workout-audio';

export function ActiveWorkoutHeader({
  title,
  progress,
  audioMode,
  audioLabel,
  manualWake,
  executionStyle,
  vaultLocked = false,
  canRemoveCurrent = false,
  onExit,
  onToggleAudio,
  onToggleWake,
  onToggleRotationMode,
  onAddExercise,
  onRemoveCurrent,
}: {
  title: string;
  progress: number;
  audioMode: WorkoutAudioMode;
  audioLabel: string;
  manualWake: boolean;
  executionStyle: WorkoutExecutionStyle;
  vaultLocked?: boolean;
  canRemoveCurrent?: boolean;
  onExit: () => void;
  onToggleAudio: () => void;
  onToggleWake: () => void;
  onToggleRotationMode?: () => void;
  onAddExercise?: () => void;
  onRemoveCurrent?: () => void;
}) {
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const showMenu = Boolean(onToggleRotationMode || (!vaultLocked && onAddExercise) || canRemoveCurrent);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="tr-press inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <ArrowLeft size={14} /> Salir
        </button>

        {vaultLocked ? (
          <span
            title="Diario y datos privados protegidos"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)]"
          >
            <Lock size={11} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>Bóveda bloqueada</span>
          </span>
        ) : (
          <span className="truncate text-xs font-medium tabular-nums text-[var(--ink-soft)]">{title}</span>
        )}

        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioLabel}
            title={audioLabel}
            className="tr-press grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            {audioMode === 'muted' ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            aria-pressed={manualWake}
            aria-label="Pantalla fija"
            onClick={onToggleWake}
            title="Pantalla fija"
            className={`tr-press grid size-9 cursor-pointer place-items-center rounded-full ${
              manualWake
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            <Sun size={14} />
          </button>
          {showMenu && (
            <>
              <button
                type="button"
                aria-label="Más opciones de la sesión"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="tr-press grid size-9 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <MoreHorizontal size={16} />
              </button>
              <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones de la sesión">
                <div className="flex min-w-48 flex-col gap-0.5 text-xs">
                  {onToggleRotationMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleRotationMode();
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                    >
                      <span>Modo rotando</span>
                      <span className="text-[11px] text-[var(--ink-faint)]">
                        {executionStyle === 'circuit' ? 'Sí' : 'No'}
                      </span>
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
                      + Agregar ejercicio hoy
                    </button>
                  )}
                  {canRemoveCurrent && onRemoveCurrent && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onRemoveCurrent();
                      }}
                      className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--tr-muscle-pain)] hover:bg-[var(--bg-inset)]"
                    >
                      Quitar de hoy
                    </button>
                  )}
                </div>
              </Popover>
            </>
          )}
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
