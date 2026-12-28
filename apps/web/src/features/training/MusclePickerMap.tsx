import { motion, useReducedMotion } from 'motion/react';
import { timing } from '../../lib/motion';
import { useMemo, useRef, useState } from 'react';
import Body, { type ExtendedBodyPart, type Slug } from 'react-muscle-highlighter';
import { MUSCLE_GROUPS, MUSCLE_LABELS_ES, MUSCLE_SIDES, type MuscleGroup } from '@laifos/core';
import { triggerHaptic } from '../../lib/sound-haptics';

const VALID_MUSCLES = new Set<string>(MUSCLE_GROUPS);
const SILHOUETTE_SLUGS: readonly Slug[] = [
  'head',
  'hair',
  'neck',
  'hands',
  'feet',
  'knees',
  'ankles',
  'tibialis',
  'adductors',
];

/** Cycles a muscle through: none -> primary -> secondary -> none. */
export function cycleMuscleSelection(
  muscle: MuscleGroup,
  primaryMuscles: readonly MuscleGroup[],
  secondaryMuscles: readonly MuscleGroup[],
): { primaryMuscles: MuscleGroup[]; secondaryMuscles: MuscleGroup[] } {
  const isPrimary = primaryMuscles.includes(muscle);
  const isSecondary = secondaryMuscles.includes(muscle);

  if (!isPrimary && !isSecondary) {
    return {
      primaryMuscles: [...primaryMuscles, muscle],
      secondaryMuscles: [...secondaryMuscles],
    };
  }
  if (isPrimary) {
    return {
      primaryMuscles: primaryMuscles.filter((m) => m !== muscle),
      secondaryMuscles: isSecondary ? [...secondaryMuscles] : [...secondaryMuscles, muscle],
    };
  }
  return {
    primaryMuscles: [...primaryMuscles],
    secondaryMuscles: secondaryMuscles.filter((m) => m !== muscle),
  };
}

export function MusclePickerMap({
  primaryMuscles,
  secondaryMuscles,
  bodyModel = 'male',
  readOnly = false,
  compact = false,
  onChange,
}: {
  primaryMuscles: readonly MuscleGroup[];
  secondaryMuscles: readonly MuscleGroup[];
  bodyModel?: 'male' | 'female';
  readOnly?: boolean;
  compact?: boolean;
  onChange?: (next: { primaryMuscles: MuscleGroup[]; secondaryMuscles: MuscleGroup[] }) => void;
}) {
  const reduced = useReducedMotion();
  const [side, setSide] = useState<'front' | 'back'>(() =>
    readOnly && primaryMuscles.length && primaryMuscles.every((m) => MUSCLE_SIDES[m] === 'back') ? 'back' : 'front',
  );
  const [hovered, setHovered] = useState<MuscleGroup | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const bodyData = useMemo<ExtendedBodyPart[]>(() => {
    const out: ExtendedBodyPart[] = SILHOUETTE_SLUGS.map((slug) => ({
      slug,
      color: 'var(--tr-silhouette-base)',
      styles: { stroke: 'none', strokeWidth: 0 },
    }));
    for (const m of MUSCLE_GROUPS) {
      const isPrimary = primaryMuscles.includes(m);
      const isSecondary = secondaryMuscles.includes(m);
      const isHovered = hovered === m;
      const baseColor = isPrimary
        ? 'var(--tr-muscle-primary)'
        : isSecondary
          ? 'var(--tr-muscle-secondary)'
          : 'var(--tr-muscle-fresh)';
      out.push({
        slug: m as Slug,
        color: isHovered ? `color-mix(in oklch, var(--accent) 72%, ${baseColor})` : baseColor,
      });
    }
    return out;
  }, [primaryMuscles, secondaryMuscles, hovered]);

  const handlePress = (part: ExtendedBodyPart) => {
    if (readOnly || !onChange || !part.slug || !VALID_MUSCLES.has(part.slug)) return;
    const muscle = part.slug as MuscleGroup;
    triggerHaptic('selection');
    onChange(cycleMuscleSelection(muscle, primaryMuscles, secondaryMuscles));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const slug = (e.target as Element | null)?.closest('path')?.getAttribute('id') ?? '';
    setHovered(VALID_MUSCLES.has(slug) ? (slug as MuscleGroup) : null);
  };

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHovered(null)}
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-h-4 text-xs font-medium text-[var(--ink-soft)]">
          {hovered ? MUSCLE_LABELS_ES[hovered] : ''}
        </span>

        <div className="flex items-center gap-3">
          {(['front', 'back'] as const).map((nextSide) => (
            <button
              key={nextSide}
              type="button"
              aria-pressed={side === nextSide}
              onClick={() => setSide(nextSide)}
              className={`cursor-pointer px-1.5 py-1 text-xs font-medium transition-colors ${
                side === nextSide ? 'text-[var(--ink)] underline underline-offset-4' : 'text-[var(--ink-faint)]'
              }`}
            >
              {nextSide === 'front' ? 'Frente' : 'Espalda'}
            </button>
          ))}
        </div>
      </div>

      <motion.div key={side} initial={reduced ? false : { opacity: 0.4, x: side === 'front' ? -6 : 6 }}
        animate={{ opacity: 1, x: 0 }} transition={timing.quick} className={`training-body-svg ${compact ? 'training-body-mini' : 'training-body-compact'} flex justify-center`}>
        <Body
          data={bodyData}
          side={side}
          gender={bodyModel}
          scale={compact ? 0.85 : 0.94}
          defaultFill="var(--tr-silhouette-base)"
          defaultStroke="var(--tr-muscle-stroke)"
          defaultStrokeWidth={0.9}
          border="none"
          onBodyPartPress={handlePress}
        />
      </motion.div>

      {(primaryMuscles.length > 0 || secondaryMuscles.length > 0) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-soft)]">
          {primaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--tr-muscle-primary)]" aria-hidden="true" />
              {primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
            </span>
          )}
          {secondaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--tr-muscle-secondary)]" aria-hidden="true" />
              {secondaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
