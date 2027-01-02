import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { evaluateMotionFrame, evaluateMotionMeta } from './kinematics';
import type { ExerciseMotionSpec, MotionFrameMeta, SolvedPose } from './types';

export function useMotionPlayback(
  spec: ExerciseMotionSpec,
  reduced: boolean,
  applyPose: (pose: SolvedPose, progress: number, meta: MotionFrameMeta) => void,
) {
  const stage = useRef<SVGSVGElement>(null);
  const timeline = useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = useState(!reduced);
  const [slow, setSlow] = useState(false);
  const initial = !reduced ? 0 : spec.tempo === 'alternate' ? 0.25 : spec.tempo === 'eccentric' ? 0.2 : 0.5;
  const position = useRef(initial);

  function draw(progress: number) {
    position.current = progress;
    applyPose(evaluateMotionFrame(spec, progress), progress, evaluateMotionMeta(spec, progress));
    if (timeline.current) timeline.current.value = String(Math.round(progress * 1000));
  }
  const frame = useEffectEvent(draw);

  useEffect(() => {
    setPlaying(!reduced);
    frame(initial);
  }, [initial, reduced, spec]);

  useEffect(() => {
    if (!playing || !stage.current) return;
    let visible = true;
    let request = 0;
    let previous: number | undefined;

    function tick(now: number) {
      const elapsed = now - (previous ?? now);
      previous = now;
      frame((position.current + elapsed / (spec.cycleMs * (slow ? 2 : 1))) % 1);
      request = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(request);
      previous = undefined;
      if (visible && !document.hidden) request = requestAnimationFrame(tick);
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      sync();
    });
    observer?.observe(stage.current);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      cancelAnimationFrame(request);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [playing, slow, spec]);

  return {
    stage, timeline, playing, slow, initial,
    toggle: () => setPlaying((value) => !value),
    toggleSpeed: () => setSlow((value) => !value),
    seek: (progress: number) => {
      setPlaying(false);
      draw(progress);
    },
  };
}
