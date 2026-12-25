import { memo, useCallback, useMemo, useRef, useState } from 'react';
import Body, { type ExtendedBodyPart, type Slug } from 'react-muscle-highlighter';
import { motion, useReducedMotion } from 'motion/react';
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

const BodySilhouette = memo(function BodySilhouette({
  data,
  side,
  gender,
  scale,
  onPress,
}: {
  data: ExtendedBodyPart[];
  side: 'front' | 'back';
  gender: 'male' | 'female';
  scale: number;
  onPress: (part: ExtendedBodyPart) => void;
}) {
  return (
    <Body
      data={data}
      side={side}
      gender={gender}
      scale={scale}
      defaultFill="var(--tr-silhouette-base)"
      defaultStroke="var(--tr-muscle-stroke)"
      defaultStrokeWidth={0.9}
      border="none"
      onBodyPartPress={onPress}
    />
  );
});

export interface MuscleClickAnchor {
  x: number;
  y: number;
}

export interface AnatomicalBodyMapProps {
  muscleMap: MuscleReadinessMap;
  previewMuscles?: readonly MuscleGroup[];
  activeMuscle?: MuscleGroup | null;
  bodyModel?: 'male' | 'female';
  compact?: boolean;
  onSelectMuscle?: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
}

export function AnatomicalBodyMap({
  muscleMap,
  previewMuscles = [],
  activeMuscle = null,
  bodyModel = 'male',
  compact = false,
  onSelectMuscle,
}: AnatomicalBodyMapProps) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [hovered, setHovered] = useState<MuscleGroup | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const hoveredRef = useRef<MuscleGroup | null>(null);
  const lastClickAnchorRef = useRef<MuscleClickAnchor | undefined>(undefined);
  const reduced = useReducedMotion();

  const previewSet = useMemo(() => new Set<MuscleGroup>(previewMuscles), [previewMuscles]);

  const bodyData = useMemo<ExtendedBodyPart[]>(() => {
    const silhouette = SILHOUETTE_SLUGS.map<ExtendedBodyPart>((slug) => ({
      slug,
      color: 'var(--tr-silhouette-base)',
    }));
    const muscles = MUSCLE_GROUPS.map<ExtendedBodyPart>((slug) => {
      const isActive = activeMuscle === slug;
      const isHovered = hovered === slug;
      const isPreview = previewSet.has(slug);
      const baseColor = colorForState(muscleMap[slug].state);
      return {
        slug: slug as Slug,
        color: isActive
          ? `color-mix(in oklch, var(--accent) 82%, ${baseColor})`
          : isHovered
            ? `color-mix(in oklch, var(--accent) 78%, ${baseColor})`
            : isPreview
              ? `color-mix(in oklch, var(--accent) 68%, ${baseColor})`
              : baseColor,
        ...(isActive ? { styles: { stroke: 'var(--accent)', strokeWidth: 1.45 } } : {}),
      };
    });
    return [...silhouette, ...muscles];
  }, [muscleMap, activeMuscle, hovered, previewSet]);

  const handlePress = useCallback(
    (part: ExtendedBodyPart) => {
      if (!onSelectMuscle || !part.slug || !VALID_MUSCLES.has(part.slug)) return;
      onSelectMuscle(part.slug as MuscleGroup, lastClickAnchorRef.current);
    },
    [onSelectMuscle],
  );

  // Move tooltip via GPU transform directly on DOM ref — ZERO React re-renders per mouse pixel!
  const positionTooltip = (clientX: number, clientY: number) => {
    const wrap = wrapRef.current;
    const tip = tooltipRef.current;
    if (!wrap || !tip) return;
    const rect = wrap.getBoundingClientRect();
    const x = Math.max(12, Math.min(clientX - rect.left + 14, rect.width - 210));
    const y = Math.max(0, clientY - rect.top - 44);
    tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.target as Element | null;
    const path = target?.closest('path');
    const slug = path?.getAttribute('id') ?? '';
    if (VALID_MUSCLES.has(slug)) {
      const next = slug as MuscleGroup;
      if (hoveredRef.current !== next) {
        hoveredRef.current = next;
        setHovered(next);
      }
      positionTooltip(event.clientX, event.clientY);
    } else if (hoveredRef.current !== null) {
      hoveredRef.current = null;
      setHovered(null);
    }
  };

  const handlePointerLeave = () => {
    if (hoveredRef.current !== null) {
      hoveredRef.current = null;
      setHovered(null);
    }
  };

  const hoveredInfo = hovered && hovered !== activeMuscle ? muscleMap[hovered] : null;
  const desktopScale = compact ? 0.96 : 1.24;
  const mobileScale = compact ? 0.96 : 1.18;

  return (
    <div
      ref={wrapRef}
      onPointerDown={(event) => {
        lastClickAnchorRef.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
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

      {/* Desktop floating hover tooltip — GPU translate3d via ref, zero re-renders per pixel */}
      <div
        ref={tooltipRef}
        aria-hidden={!hoveredInfo}
        className={`pointer-events-none absolute top-0 left-0 z-20 hidden rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink)] transition-opacity duration-100 md:block ${
          hoveredInfo ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {hoveredInfo && (
          <>
            <span className="font-semibold">{MUSCLE_LABELS_ES[hoveredInfo.muscle]}</span>
            <span className="ml-2 text-[var(--ink-soft)]">{stateLabelEs(hoveredInfo.state)}</span>
            {hoveredInfo.nextTransitionEs && (
              <span className="block text-[11px] text-[var(--ink-soft)]">
                {hoveredInfo.nextTransitionEs}
              </span>
            )}
            {hoveredInfo.source === 'workout' && hoveredInfo.lastWorkedAt && (
              <span className="block text-[11px] text-[var(--ink-faint)]">
                {hoveredInfo.detailEs.replace(/^[^—]+—\s*/, '')}
              </span>
            )}
          </>
        )}
      </div>

      {/* Desktop side-by-side */}
      <div
        className={`training-body-svg ${compact ? 'training-body-compact' : ''} hidden md:grid md:grid-cols-2 md:gap-2`}
      >
        <div className="flex flex-col items-center">
          <BodySilhouette data={bodyData} side="front" gender={bodyModel} scale={desktopScale} onPress={handlePress} />
          <span className="mt-2 text-[11px] tracking-wide text-[var(--ink-faint)]">Frente</span>
        </div>
        <div className="flex flex-col items-center">
          <BodySilhouette data={bodyData} side="back" gender={bodyModel} scale={desktopScale} onPress={handlePress} />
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
          <BodySilhouette data={bodyData} side={side} gender={bodyModel} scale={mobileScale} onPress={handlePress} />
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
