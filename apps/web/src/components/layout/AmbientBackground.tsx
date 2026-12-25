import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useAppearance, type AppearanceBackgroundId } from '../../lib/appearance';

export function resolveAmbientMotionState({
  background,
  backgroundMotion,
  reducedMotion,
  immersive,
  documentHidden,
}: {
  background: AppearanceBackgroundId;
  backgroundMotion: boolean;
  reducedMotion: boolean;
  immersive: boolean;
  documentHidden: boolean;
}): { animate: boolean; paused: boolean } {
  const isAnimatedType = background === 'aurora' || background === 'mist';
  const animate = isAnimatedType && backgroundMotion && !reducedMotion;
  const paused = !animate || immersive || documentHidden;
  return { animate, paused };
}

export function AmbientBackground({
  immersive = false,
  backgroundOverride,
  motionOverride,
  reducedOverride,
}: {
  immersive?: boolean;
  backgroundOverride?: AppearanceBackgroundId;
  motionOverride?: boolean;
  reducedOverride?: boolean;
}) {
  const { config } = useAppearance();
  const hookReduced = useReducedMotion();
  const reducedMotion = typeof reducedOverride === 'boolean' ? reducedOverride : Boolean(hookReduced);
  const [hidden, setHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const background = backgroundOverride ?? config.background;
  const backgroundMotion = motionOverride ?? config.backgroundMotion;

  if (background === 'matte') return null;

  const { animate, paused } = resolveAmbientMotionState({
    background,
    backgroundMotion,
    reducedMotion,
    immersive,
    documentHidden: hidden,
  });

  return (
    <div
      aria-hidden="true"
      className="ambient-bg"
      data-bg-kind={background}
      data-animate={animate ? 'true' : 'false'}
      data-paused={paused ? 'true' : 'false'}
    >
      {background === 'aurora' && (
        <>
          <div className="ambient-orb ambient-orb--a" />
          <div className="ambient-orb ambient-orb--b" />
          <div className="ambient-orb ambient-orb--c" />
        </>
      )}
      {background === 'mist' && <div className="ambient-mist" />}
      {background === 'paper' && <div className="ambient-paper" />}
      {background === 'dots' && <div className="ambient-dots" />}
    </div>
  );
}
