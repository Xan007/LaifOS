import { useEffect, useMemo, useRef, useState } from 'react';
import Body, { type ExtendedBodyPart, type Slug } from 'react-muscle-highlighter';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  MUSCLE_GROUPS,
  MUSCLE_LABELS_ES,
  type MuscleGroup,
  type MuscleReadinessMap,
  type MuscleReadinessState,
} from '@laifos/core';
import { SPRING_TACTILE, timing } from '../../lib/motion';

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

function colorForState(state: MuscleReadinessState): string {
  if (state === 'pain') return 'var(--tr-muscle-pain)';
  if (state === 'fatigued') return 'var(--tr-muscle-fatigued)';
  if (state === 'recovering') return 'var(--tr-muscle-recovering)';
  return 'var(--tr-muscle-fresh)';
}

function stateLabelEs(state: MuscleReadinessState): string {
  if (state === 'pain') return 'Molestia';
  if (state === 'fatigued') return 'Cansado';
  if (state === 'recovering') return 'Recuperando';
  return 'Listo';
}

function useMuscleHoverSync(containerRef: React.RefObject<HTMLDivElement | null>, hovered: MuscleGroup | null) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const paths = el.querySelectorAll('path');
    for (const p of paths) {
      const slug = p.getAttribute('id') ?? '';
      if (VALID_MUSCLES.has(slug)) {
        p.setAttribute('data-muscle', 'true');
        if (hovered && slug === hovered) p.setAttribute('data-hovered', 'true');
        else p.removeAttribute('data-hovered');
      }
    }
  }, [containerRef, hovered]);
}

export interface AnatomicalBodyMapProps {
  muscleMap: MuscleReadinessMap;
  previewMuscles?: readonly MuscleGroup[];
  bodyModel?: 'male' | 'female';
  compact?: boolean;
  onSelectMuscle?: (muscle: MuscleGroup) => void;
}

export function AnatomicalBodyMap({
  muscleMap,
  previewMuscles = [],
  bodyModel = 'male',
  compact = false,
  onSelectMuscle,
}: AnatomicalBodyMapProps) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [hovered, setHovered] = useState<MuscleGroup | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const previewSet = useMemo(() => new Set<MuscleGroup>(previewMuscles), [previewMuscles]);
  useMuscleHoverSync(wrapRef, hovered);

  const bodyData = useMemo<ExtendedBodyPart[]>(() => {
    const silhouette = SILHOUETTE_SLUGS.map<ExtendedBodyPart>((slug) => ({
      slug,
      color: 'var(--tr-silhouette-base)',
    }));
    const muscles = MUSCLE_GROUPS.map<ExtendedBodyPart>((slug) => {
      const isHovered = hovered === slug;
      const isPreview = previewSet.has(slug);
      const baseColor = colorForState(muscleMap[slug].state);
      return {
        slug: slug as Slug,
        color: isHovered
          ? `color-mix(in oklch, var(--accent) 78%, ${baseColor})`
          : isPreview
            ? `color-mix(in oklch, var(--accent) 68%, ${baseColor})`
            : baseColor,
      };
    });
    return [...silhouette, ...muscles];
  }, [muscleMap, hovered, previewSet]);

  const handlePress = (part: ExtendedBodyPart) => {
    if (!onSelectMuscle || !part.slug || !VALID_MUSCLES.has(part.slug)) return;
    onSelectMuscle(part.slug as MuscleGroup);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.target as Element | null;
    const path = target?.closest('path');
    const slug = path?.getAttribute('id') ?? '';
    if (VALID_MUSCLES.has(slug)) {
      const rect = wrapRef.current?.getBoundingClientRect();
      setHovered(slug as MuscleGroup);
      if (rect) {
        setPointer({ x: event.clientX - rect.left, y: event.clientY - rect.top });
      }
    } else if (hovered !== null) {
      setHovered(null);
    }
  };

  const hoveredInfo = hovered ? muscleMap[hovered] : null;
  const hasPreview = previewMuscles.length > 0;

  return (
    <div
      ref={wrapRef}
      data-hover-active={hovered ? 'true' : hasPreview ? 'false' : 'false'}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        setHovered(null);
        setPointer(null);
      }}
      className="relative space-y-4 md:space-y-5"
    >
      {/* Mobile Front / Back switcher */}
      <div className="flex justify-center gap-5 md:hidden">
        {(['front', 'back'] as const).map((nextSide) => {
          const active = side === nextSide;
          return (
            <button
              key={nextSide}
              type="button"
              onClick={() => setSide(nextSide)}
              aria-pressed={active}
              className={`relative min-h-9 cursor-pointer px-2 text-sm font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
              }`}
            >
              {nextSide === 'front' ? 'Frente' : 'Espalda'}
              {active && (
                <motion.span
                  layoutId={compact ? 'body-side-compact' : 'body-side-main'}
                  transition={SPRING_TACTILE}
                  className="workspace-underline"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop floating hover tooltip */}
      <AnimatePresence>
        {hoveredInfo && pointer && (
          <motion.div
            key={hoveredInfo.muscle}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            transition={reduced ? timing.quick : SPRING_TACTILE}
            style={{
              left: Math.max(16, Math.min(pointer.x + 14, (wrapRef.current?.clientWidth ?? 400) - 210)),
              top: Math.max(0, pointer.y - 44),
            }}
            className="pointer-events-none absolute z-20 hidden rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink)] md:block"
          >
            <span className="font-semibold">{MUSCLE_LABELS_ES[hoveredInfo.muscle]}</span>
            <span className="ml-2 text-[var(--ink-soft)]">{stateLabelEs(hoveredInfo.state)}</span>
            {hoveredInfo.source === 'workout' && hoveredInfo.lastWorkedAt && (
              <span className="block text-[11px] text-[var(--ink-faint)]">
                {hoveredInfo.detailEs.replace(/^[^—]+—\s*/, '')}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop side-by-side */}
      <div
        data-hover-active={hovered ? 'true' : 'false'}
        className={`training-body-svg ${compact ? 'training-body-compact' : ''} hidden md:grid md:grid-cols-2 md:gap-2`}
      >
        <div className="flex flex-col items-center">
          <Body
            data={bodyData}
            side="front"
            gender={bodyModel}
            scale={compact ? 0.96 : 1.24}
            defaultFill="var(--tr-silhouette-base)"
            defaultStroke="var(--tr-muscle-stroke)"
            defaultStrokeWidth={0.9}
            border="none"
            onBodyPartPress={handlePress}
          />
          <span className="mt-2 text-[11px] tracking-wide text-[var(--ink-faint)]">Frente</span>
        </div>
        <div className="flex flex-col items-center">
          <Body
            data={bodyData}
            side="back"
            gender={bodyModel}
            scale={compact ? 0.96 : 1.24}
            defaultFill="var(--tr-silhouette-base)"
            defaultStroke="var(--tr-muscle-stroke)"
            defaultStrokeWidth={0.9}
            border="none"
            onBodyPartPress={handlePress}
          />
          <span className="mt-2 text-[11px] tracking-wide text-[var(--ink-faint)]">Espalda</span>
        </div>
      </div>

      {/* Mobile animated single side */}
      <div className={`training-body-svg ${compact ? 'training-body-compact' : ''} md:hidden`}>
        <motion.div
          key={side}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: side === 'front' ? -14 : 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={reduced ? timing.quick : SPRING_TACTILE}
          className="flex justify-center"
        >
          <Body
            data={bodyData}
            side={side}
            gender={bodyModel}
            scale={compact ? 0.96 : 1.18}
            defaultFill="var(--tr-silhouette-base)"
            defaultStroke="var(--tr-muscle-stroke)"
            defaultStrokeWidth={0.9}
            border="none"
            onBodyPartPress={handlePress}
          />
        </motion.div>
      </div>

      {/* Ultra-minimal 1-line legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-[var(--ink-faint)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-fresh)]" aria-hidden="true" />
          Listo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-recovering)]" aria-hidden="true" />
          Recuperando
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-fatigued)]" aria-hidden="true" />
          Cansado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-pain)]" aria-hidden="true" />
          Molestia
        </span>
      </div>
    </div>
  );
}
