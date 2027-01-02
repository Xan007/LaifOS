import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CalisthenicsExercise } from '@laifos/core';
import { timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { getExerciseTechnique } from './exerciseTechniqueGuides';
import { ExerciseMotionDemo, getExerciseMotion } from './motion';
import { VideoReferenceCard } from './VideoReferenceCard';

const DEMO_PREF_KEY = 'laifos:training:showWorkoutDemo';

function readShowDemoPref(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(DEMO_PREF_KEY);
    return value === null ? null : value === '1';
  } catch {
    return null;
  }
}

export function ActiveExerciseHeading({
  name,
  cue,
  tempo,
  groupLabel,
  exercise,
  motionSpecOverride,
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
  motionSpecOverride?: CalisthenicsExercise['motionSpec'];
  easierEx?: CalisthenicsExercise;
  harderEx?: CalisthenicsExercise;
  vaultLocked: boolean;
  showGuide: boolean;
  onToggleGuide: () => void;
  onSwapExercise: (ex: CalisthenicsExercise) => void;
}) {
  const reduced = useReducedMotion();
  const [demoPreference, setDemoPreference] = useState(readShowDemoPref);
  const showDemo = demoPreference ?? showGuide;
  const hasVariants = Boolean(easierEx || harderEx);

  const motionSpec = useMemo(
    () => getExerciseMotion(exercise ?? { id: '', name }, motionSpecOverride),
    [exercise, motionSpecOverride, name],
  );
  const techniqueGuide = useMemo(
    () => (!vaultLocked ? getExerciseTechnique(exercise ?? { id: '', name }) : undefined),
    [exercise, name, vaultLocked],
  );

  const hasExtraGuide =
    !vaultLocked &&
    Boolean(exercise?.notes || (exercise?.mediaLinks.length ?? 0) > 0 || techniqueGuide);
  const cueNeedsExpand = cue.length > 62 || hasExtraGuide;

  const toggleDemo = () => {
    triggerHaptic('selection');
    setDemoPreference(!showDemo);
    try {
      window.localStorage.setItem(DEMO_PREF_KEY, showDemo ? '0' : '1');
    } catch {
      // Keep the preference for this exercise when storage is unavailable.
    }
  };

  return (
    <>
      <div className="w-full min-w-0 space-y-1.5 text-center [overflow-wrap:anywhere]">
        <AnimatePresence initial={false}>
          {motionSpec && showDemo && (
            <motion.div
              key={`demo-${motionSpec.id}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={timing.quick}
              className="mx-auto w-full max-w-[220px] overflow-hidden pb-1"
            >
              <ExerciseMotionDemo spec={motionSpec} exerciseName={name} frameless />
            </motion.div>
          )}
        </AnimatePresence>

        {groupLabel && (
          <span className="block text-xs font-medium tracking-[0.06em] uppercase text-[var(--accent)]">
            {groupLabel}
          </span>
        )}
        <h2 className="text-center text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-[26px]">
          {name}
        </h2>
        {cue && (
          <p className={`mx-auto max-w-md text-center text-sm leading-relaxed text-[var(--ink-soft)] ${cueNeedsExpand && !showGuide ? 'line-clamp-2' : ''}`}>
            {cue}
          </p>
        )}
        {tempo && <p className="text-sm tabular-nums text-[var(--ink-faint)]">Tempo {tempo}</p>}

        {(motionSpec || cueNeedsExpand || easierEx || harderEx) && (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-0.5 text-xs">
            {motionSpec && (showGuide || !cueNeedsExpand || demoPreference === true) && (
              <button
                type="button"
                aria-pressed={showDemo}
                onClick={toggleDemo}
                className="!min-h-11 !min-w-0 cursor-pointer rounded-full px-2 text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                {showDemo ? 'Ocultar forma' : 'Ver forma'}
              </button>
            )}
            {(cueNeedsExpand || hasVariants) && (
              <button
                type="button"
                aria-expanded={showGuide}
                onClick={onToggleGuide}
                className="!min-h-11 !min-w-0 cursor-pointer rounded-full px-2 font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                {showGuide ? 'Cerrar' : hasVariants ? (cueNeedsExpand ? 'Técnica y variantes' : 'Variantes') : 'Cómo hacerlo'}
              </button>
            )}
          </div>
        )}
        {showGuide && hasVariants && (
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            {easierEx && (
              <button
                type="button"
                title={`Cambiar a ${easierEx.name}`}
                onClick={() => { triggerHaptic('selection'); onSwapExercise(easierEx); }}
                className="!min-h-11 !min-w-0 cursor-pointer rounded-full px-2 text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                Más fácil / {easierEx.name}
              </button>
            )}
            {harderEx && (
              <button
                type="button"
                title={`Cambiar a ${harderEx.name}`}
                onClick={() => { triggerHaptic('selection'); onSwapExercise(harderEx); }}
                className="!min-h-11 !min-w-0 cursor-pointer rounded-full px-2 text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                Más difícil / {harderEx.name}
              </button>
            )}
          </div>
        )}
      </div>

      {!vaultLocked && showGuide && hasExtraGuide && (
        <div className="w-full space-y-3 border-t border-[var(--line)] pt-3.5 text-left">
          {techniqueGuide && (
            <div className="space-y-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              <ol className="space-y-1.5">
                {techniqueGuide.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-grid size-4 shrink-0 place-items-center rounded-full bg-[var(--bg-inset)] text-[10px] font-medium text-[var(--ink)]">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="text-[var(--ink-soft)]">
                <span className="font-medium text-[var(--ink)]">Fíjate en:</span> {techniqueGuide.watchFor}
              </p>
            </div>
          )}
          {exercise?.notes && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-soft)]">
              {exercise.notes}
            </p>
          )}
          {exercise?.mediaLinks.map((link) => (
            <VideoReferenceCard key={link.id} link={link} defaultExpanded={false} compact />
          ))}
        </div>
      )}
    </>
  );
}
