import { ArrowLeft, Sun, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import type { WorkoutAudioMode } from '../../lib/workout-audio';

export function ActiveWorkoutHeader({
  title,
  progress,
  audioMode,
  audioLabel,
  manualWake,
  onExit,
  onToggleAudio,
  onToggleWake,
}: {
  title: string;
  progress: number;
  audioMode: WorkoutAudioMode;
  audioLabel: string;
  manualWake: boolean;
  onExit: () => void;
  onToggleAudio: () => void;
  onToggleWake: () => void;
}) {
  const reduced = useReducedMotion();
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
        <span className="text-xs font-medium tabular-nums text-[var(--ink-soft)]">{title}</span>
        <div className="flex items-center gap-1.5">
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
