import type { CalisthenicsExercise } from '@laifos/core';
import { triggerHaptic } from '../../lib/sound-haptics';
import { VideoReferenceCard } from './VideoReferenceCard';

export function ActiveExerciseHeading({
  name,
  cue,
  tempo,
  groupLabel,
  exercise,
  easierEx,
  harderEx,
  vaultLocked,
  showGuide,
  onToggleGuide,
  onSwapExercise,
}: {
  name: string;
  cue: string;
  tempo?: string;
  groupLabel?: string;
  exercise?: CalisthenicsExercise;
  easierEx?: CalisthenicsExercise;
  harderEx?: CalisthenicsExercise;
  vaultLocked: boolean;
  showGuide: boolean;
  onToggleGuide: () => void;
  onSwapExercise: (ex: CalisthenicsExercise) => void;
}) {
  const hasExtraGuide = !vaultLocked && Boolean(exercise?.notes || (exercise?.mediaLinks.length ?? 0) > 0);
  const cueNeedsExpand = cue.length > 85 || hasExtraGuide;

  return (
    <>
      <div className="space-y-2 text-center">
        {groupLabel && (
          <span className="block text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--accent)]">
            {groupLabel}
          </span>
        )}
        <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-[26px]">
          {name}
        </h2>
        {cue && (
          <p className={`mx-auto max-w-md text-sm leading-relaxed text-[var(--ink-soft)] ${cueNeedsExpand && !showGuide ? 'line-clamp-1' : ''}`}>
            {cue}
          </p>
        )}
        {tempo && <p className="text-xs tabular-nums text-[var(--ink-faint)]">Tempo {tempo}</p>}
        {(cueNeedsExpand || easierEx || harderEx) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            {cueNeedsExpand && (
              <button type="button" onClick={onToggleGuide} className="cursor-pointer text-xs font-medium text-[var(--accent)] hover:underline">
                {showGuide ? 'Ocultar' : 'Indicación'}
              </button>
            )}
            {easierEx && (
              <button
                type="button"
                title={`Cambiar a ${easierEx.name}`}
                onClick={() => { triggerHaptic('selection'); onSwapExercise(easierEx); }}
                className="tr-press cursor-pointer rounded-full bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Más fácil
              </button>
            )}
            {harderEx && (
              <button
                type="button"
                title={`Cambiar a ${harderEx.name}`}
                onClick={() => { triggerHaptic('selection'); onSwapExercise(harderEx); }}
                className="tr-press cursor-pointer rounded-full bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Más difícil
              </button>
            )}
          </div>
        )}
      </div>

      {!vaultLocked && showGuide && exercise && hasExtraGuide && (
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          {exercise.notes && <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-soft)]">{exercise.notes}</p>}
          {exercise.mediaLinks.map((link) => (
            <VideoReferenceCard key={link.id} link={link} defaultExpanded={exercise.mediaLinks.length === 1} />
          ))}
        </div>
      )}
    </>
  );
}
