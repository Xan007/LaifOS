import { useMemo, useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { ExerciseCharacter, type CharacterHandle } from './ExerciseCharacter';
import { evaluateMotionFrame, evaluateMotionMeta } from './kinematics';
import { MotionDynamicLayer, type DynamicPropsHandle } from './MotionCustomLayer';
import { motionViewBox } from './motionFrame';
import { MotionGuidesLayer, MotionPropsLayer } from './MotionPropsLayer';
import type { ExerciseMotionSpec, MotionFrameMeta, SolvedPose } from './types';
import { useMotionPlayback } from './useMotionPlayback';

export function ExerciseMotionDemo({
  spec,
  exerciseName,
  compact = false,
  frameless = false,
}: {
  spec: ExerciseMotionSpec;
  exerciseName: string;
  compact?: boolean;
  frameless?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const character = useRef<CharacterHandle>(null);
  const backProps = useRef<DynamicPropsHandle>(null);
  const frontProps = useRef<DynamicPropsHandle>(null);

  const applyPose = (pose: SolvedPose, progress: number, meta: MotionFrameMeta) => {
    character.current?.draw(pose, meta);
    backProps.current?.draw(pose, progress);
    frontProps.current?.draw(pose, progress);
  };

  const { stage, timeline, playing, slow, initial, toggle, toggleSpeed, seek } =
    useMotionPlayback(spec, reduced, applyPose);
  const viewBox = useMemo(() => motionViewBox(spec), [spec]);
  const initialPose = useMemo(() => evaluateMotionFrame(spec, initial), [spec, initial]);
  const initialMeta = useMemo(() => evaluateMotionMeta(spec, initial), [spec, initial]);
  const svg = (
    <svg
      ref={stage}
      viewBox={viewBox}
      role="img"
      aria-label={`Demostración visual de ${exerciseName}`}
      className={`mx-auto block w-full ${frameless ? 'max-h-[112px]' : compact ? 'max-h-[156px]' : 'max-h-[184px]'}`}
    >
      <MotionPropsLayer props={spec.props} />
      <MotionDynamicLayer ref={backProps} props={spec.props} pose={initialPose} phase={initial} layer="back" />
      <MotionGuidesLayer guides={spec.guides} />
      <ExerciseCharacter ref={character} spec={spec} pose={initialPose} meta={initialMeta} />
      <MotionDynamicLayer ref={frontProps} props={spec.props} pose={initialPose} phase={initial} layer="front" />
    </svg>
  );

  if (frameless) {
    return (
      <button
        type="button"
        data-motion-control
        onClick={toggle}
        aria-label={playing ? `Pausar demostración de ${exerciseName}` : `Reproducir demostración de ${exerciseName}`}
        title={playing ? 'Toca para pausar' : 'Toca para reproducir'}
        className="block w-full !min-h-0 !min-w-0 cursor-pointer bg-transparent p-0 focus-visible:rounded-xl"
      >
        {svg}
      </button>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[var(--bg-inset)]/45 ${
        compact ? 'px-2 pt-2 pb-1.5' : 'px-3 pt-2.5 pb-2'
      }`}
    >
      <button
        type="button"
        data-motion-control
        onClick={toggle}
        aria-label={playing ? 'Pausar demostración' : 'Reproducir demostración'}
        className="block w-full cursor-pointer rounded-xl"
      >
        {svg}
      </button>
      <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? 'Pausar' : 'Reproducir'}
          className="tr-press grid size-10 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-[var(--bg-elevated)]"
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        {spec.tempo === 'hold' ? (
          <span>{spec.phaseLabel}</span>
        ) : (
          <>
            <input
              ref={timeline}
              type="range"
              min={0}
              max={1000}
              defaultValue={initial * 1000}
              aria-label="Posición de la repetición"
              onChange={(event) => seek(event.currentTarget.valueAsNumber / 1000)}
              data-no-swipe="true"
              className="tr-motion-seek h-10 min-w-0 flex-1 cursor-pointer rounded-full"
            />
            <button
              type="button"
              aria-label="Cámara lenta"
              aria-pressed={slow}
              onClick={toggleSpeed}
              className="tr-press h-10 !min-w-11 cursor-pointer rounded-full font-medium tabular-nums hover:bg-[var(--bg-elevated)] aria-pressed:text-[var(--accent)]"
            >
              {slow ? '0,5×' : '1×'}
            </button>
          </>
        )}
      </div>
      {spec.tempo !== 'hold' && (
        <p className="pb-1 text-center text-xs font-medium text-[var(--ink-soft)]">{spec.phaseLabel}</p>
      )}
    </div>
  );
}
