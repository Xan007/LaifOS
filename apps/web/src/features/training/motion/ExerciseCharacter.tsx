import { useImperativeHandle, useRef, type Ref } from 'react';
import {
  computeCharacterTransforms,
  computeHeadParts,
  resolveLimbLayers,
} from './characterGeometry';
import type { ExerciseMotionSpec, MotionFrameMeta, SolvedPose } from './types';

const skin = 'color-mix(in oklab, oklch(88% 0.048 60) 85%, var(--ink))';
const hair = 'oklch(34% calc(0.08 * var(--chroma-a)) var(--hue-a))';
const shorts = 'color-mix(in oklab, var(--accent) 34%, oklch(33% calc(0.06 * var(--chroma-a)) var(--hue-a)))';
const shirt = 'var(--accent)';
const shoe = 'oklch(94% calc(0.03 * var(--chroma-a)) var(--hue-a))';

type Part = keyof ReturnType<typeof computeCharacterTransforms>;
export type CharacterHandle = { draw: (pose: SolvedPose, meta?: MotionFrameMeta) => void };

export function ExerciseCharacter({
  spec,
  pose,
  meta,
  ref,
}: {
  spec: ExerciseMotionSpec;
  pose: SolvedPose;
  meta?: MotionFrameMeta;
  ref: Ref<CharacterHandle>;
}) {
  const isFront = spec.view === 'front';
  const isBack = spec.view === 'back';
  const frontal = isFront || isBack;
  const frontShoes = spec.frontShoes ?? (frontal && spec.id !== 'ex-side-plank');
  const layers = resolveLimbLayers(spec);
  const parts = useRef<Partial<Record<Part, SVGGElement | null>>>({});
  const shirtPath = useRef<SVGPathElement | null>(null);
  const shadePath = useRef<SVGPathElement | null>(null);
  const eyeLRef = useRef<SVGEllipseElement | null>(null);
  const eyeRRef = useRef<SVGEllipseElement | null>(null);
  const earLRef = useRef<SVGEllipseElement | null>(null);
  const earRRef = useRef<SVGEllipseElement | null>(null);
  const hairRef = useRef<SVGPathElement | null>(null);

  const defaultMeta: MotionFrameMeta = meta ?? { headYaw: frontal ? 0 : (spec.facing ?? 1), torsoTwist: 0 };
  const initial = computeCharacterTransforms(pose, spec, defaultMeta);
  const initialHead = computeHeadParts(defaultMeta);

  const attach = (part: Part) => ({
    ref: (node: SVGGElement | null) => { parts.current[part] = node; },
    transform: initial[part],
  });

  useImperativeHandle(ref, () => ({
    draw(next, nextMeta) {
      const m = nextMeta ?? defaultMeta;
      const values = computeCharacterTransforms(next, spec, m);
      for (const key of Object.keys(values) as Part[]) {
        if (key === 'torsoShirt' || key === 'torsoShade') continue;
        parts.current[key]?.setAttribute('transform', values[key]);
      }
      if (frontal) {
        shirtPath.current?.setAttribute('transform', values.torsoShirt);
        shadePath.current?.setAttribute('transform', values.torsoShade);
      }
      if (isFront) {
        const hp = computeHeadParts(m);
        eyeLRef.current?.setAttribute('cx', hp.eyeL.cx.toFixed(2));
        eyeLRef.current?.setAttribute('rx', hp.eyeL.rx.toFixed(2));
        eyeLRef.current?.setAttribute('opacity', hp.eyeL.opacity.toFixed(2));
        eyeRRef.current?.setAttribute('cx', hp.eyeR.cx.toFixed(2));
        eyeRRef.current?.setAttribute('rx', hp.eyeR.rx.toFixed(2));
        eyeRRef.current?.setAttribute('opacity', hp.eyeR.opacity.toFixed(2));
        earLRef.current?.setAttribute('cx', hp.earL.cx.toFixed(2));
        earLRef.current?.setAttribute('rx', hp.earL.rx.toFixed(2));
        earRRef.current?.setAttribute('cx', hp.earR.cx.toFixed(2));
        earRRef.current?.setAttribute('rx', hp.earR.rx.toFixed(2));
        hairRef.current?.setAttribute('transform', `translate(${hp.hairShiftX.toFixed(2)} 0)`);
      }
    },
  }), [spec, frontal, isFront, defaultMeta]);

  const marker = (key: NonNullable<ExerciseMotionSpec['contactAccents']>[number]) =>
    spec.contactAccents?.includes(key) && (
      <circle r={key.startsWith('foot') ? 1.35 : 1.9} fill={shirt} stroke="var(--bg-canvas)" strokeWidth="0.8" />
    );

  function leg(side: 'N' | 'F') {
    return (
      <g opacity={spec.dimFrontLegs ? 0.55 : side === 'F' && !frontal ? 0.64 : 1}>
        <g {...attach(`shin${side}`)}>
          <path fill={skin} d="M-2.7 0 Q-3.4 5 -2.6 9 L-1.7 20 H1.7 L2.65 0Z" />
          <path fill={shoe} d="M-2.4 12 H2.25 L1.9 20 H-1.8Z" />
          <path stroke={shirt} strokeWidth="1.3" d="M-2.35 14 H2.1" />
        </g>
        <g {...attach(`thigh${side}`)}>
          <path fill={skin} d="M-4 0 H4 L2.65 20 A2.65 2.65 0 0 1 -2.65 20Z" />
          <path fill={shorts} d="M-4.8 0 A4.8 4.8 0 0 1 4.8 0 L4.4 12 Q0 13 -4.5 12Z" />
          <path stroke={shirt} strokeWidth="0.85" d="M-3.25 1 L-3 10" />
        </g>
        <g {...attach(`shoe${side}`)}>
          <path
            fill={shoe}
            stroke={shorts}
            strokeWidth=".45"
            d={frontShoes
              ? 'M-2 -2 Q0 -1 2 -2 Q3 0 2.6 1.3 Q0 2.1 -2.6 1.3 Q-3 0 -2 -2Z'
              : 'M-2.2 -2.2 Q0 -.9 1.6 -2 Q2.8 -.6 5.4 -.3 Q6.6 0 6 1.3 Q4 1.8 -1.8 1.5 Q-2.7 1.3 -2.2 -2.2Z'}
          />
          <path
            stroke={shirt}
            strokeWidth=".8"
            strokeLinecap="round"
            fill="none"
            d={frontShoes ? 'M-2.2 1 Q0 1.7 2.2 1' : 'M-1.8 1.3 Q4 1.6 5.8 1.1'}
          />
        </g>
      </g>
    );
  }

  function arm(side: 'N' | 'F') {
    return (
      <g opacity={side === 'F' && !frontal && !spec.brightFarArm ? 0.66 : 1}>
        <g {...attach(`arm${side}`)}>
          <path fill={skin} d="M-3 0 H3 L2.4 20 A2.4 3 0 0 1 -2.4 20Z" />
          <path fill={shirt} stroke={shorts} strokeWidth=".55" d="M-3.7 0 A3.7 4.5 0 0 1 3.7 0 L3.5 8 Q0 9 -3.5 8Z" />
        </g>
        <g {...attach(`forearm${side}`)}>
          <path fill={skin} d="M-2.4 0 Q-3 4 -1.55 20 H1.55 Q3 5 2.4 0Z" />
          <path fill={shorts} d="M-1.9 15 H1.9 V18 H-1.9Z" />
        </g>
        <g {...attach(`hand${side}`)}>
          <rect x="-2.4" y="-2.2" width="5.6" height="4.2" rx="1.9" fill={skin} />
          {marker(`hand${side}`)}
        </g>
      </g>
    );
  }

  function renderHead() {
    if (isBack) {
      return (
        <>
          <ellipse cx="-5.9" cy="1.1" rx="1.45" ry="1.8" fill={skin} />
          <ellipse cx="5.9" cy="1.1" rx="1.45" ry="1.8" fill={skin} />
          <path fill={skin} d="M-6 0 A6.2 6.2 0 1 1 6 0 Q6 6.2 0 6.2 Q-6 6.2 -6 0" />
          <path fill={hair} d="M-6.3 1.2 Q-6.8 -6.6 0 -7.2 Q6.8 -6.6 6.3 1.2 Q4.2 5.2 0 5.4 Q-4.2 5.2 -6.3 1.2Z" />
          <path fill={shirt} d="M-6.6 -2.6 Q0 -3.5 6.6 -2.6 L6.6 -1.1 Q0 -2 -6.6 -1.1Z" />
        </>
      );
    }
    if (isFront) {
      return (
        <>
          <ellipse ref={earLRef} cx={initialHead.earL.cx} cy="1.1" rx={initialHead.earL.rx} ry="1.8" fill={skin} />
          <ellipse ref={earRRef} cx={initialHead.earR.cx} cy="1.1" rx={initialHead.earR.rx} ry="1.8" fill={skin} />
          <path fill={skin} d="M-6 0 A6.2 6.2 0 1 1 6 0 Q6 6.3 0 6.4 Q-6 6.3 -6 0" />
          <path
            ref={hairRef}
            transform={`translate(${initialHead.hairShiftX.toFixed(2)} 0)`}
            fill={hair}
            d="M-6.3 -1 Q-6.6 -7.2 0 -7.3 Q6.6 -7.2 6.3 -1 Q3.4 -3.1 0 -2.5 Q-3.4 -3.1 -6.3 -1Z"
          />
          <path fill={shirt} d="M-6.5 -2.8 Q0 -3.7 6.5 -2.8 L6.5 -1.3 Q0 -2.1 -6.5 -1.3Z" />
          <ellipse ref={eyeLRef} cx={initialHead.eyeL.cx} cy="0.9" rx={initialHead.eyeL.rx} ry="1.2" opacity={initialHead.eyeL.opacity} fill={hair} />
          <ellipse ref={eyeRRef} cx={initialHead.eyeR.cx} cy="0.9" rx={initialHead.eyeR.rx} ry="1.2" opacity={initialHead.eyeR.opacity} fill={hair} />
        </>
      );
    }
    return (
      <>
        <path fill={skin} d="M-6 0 A6.2 6.2 0 1 1 6.4 0 Q6.6 6.4 1 6.4 Q-6 6 -6 0" />
        <path fill={hair} d="M-5 4 Q-9 1 -6 -5 Q-4 -8 0 -7 Q5 -9 7 -5 Q8 -2 4 -2 Q0 -1 -3 -2 L-4 3Z" />
        <path fill={shirt} d="M-6.8 -3 Q0 -4 6.5 -3 L6.5 -1.5 Q0 -2.3 -6.8 -1Z" />
        <circle cx="-4" cy="1.7" r="1.5" fill={skin} />
        <ellipse cx={4.2} cy=".8" rx=".8" ry="1.2" fill={hair} />
      </>
    );
  }

  return (
    <g aria-hidden="true" strokeLinejoin="round">
      {layers.legF === 'back' && leg('F')}
      {layers.legN === 'back' && leg('N')}
      {layers.armF === 'back' && arm('F')}
      {layers.armN === 'back' && arm('N')}
      <g {...attach('neck')}>
        <path stroke={skin} strokeWidth="5" d="M0 0 V20" />
        {spec.dimFrontLegs && (
          <path fill={shirt} d="M-10 0 Q-10 8 -4 8 H4 Q10 8 10 0 L6 -2 H-6Z" />
        )}
      </g>
      <g {...attach('torso')}>
        <path fill={shorts} d="M-6 22 H6 V30 Q0 35 -6 30Z" />
        <path
          ref={shirtPath}
          fill={shirt}
          transform={frontal ? initial.torsoShirt : undefined}
          d="M-6 0 Q-5 -4 0 -4 Q6 -4 6 0 Q7 7 5 15 L5.8 24 Q0 25 -5.8 24 Q-5 16 -6 9Z"
        />
        <path
          ref={shadePath}
          fill={shorts}
          opacity=".23"
          transform={frontal ? initial.torsoShade : undefined}
          d="M-5.9 4 Q-3 12 -2 22 L5 24 H-5.8 Q-5 16 -5.9 4"
        />
      </g>
      {layers.legF === 'front' && leg('F')}
      {layers.legN === 'front' && leg('N')}
      <g {...attach('head')}>{renderHead()}</g>
      {layers.armF === 'front' && arm('F')}
      {layers.armN === 'front' && arm('N')}
      <g {...attach('elbowN')}>{marker('elbowN')}</g>
      <g {...attach('kneeN')}>{marker('kneeN')}</g>
      <g {...attach('footN')}>{marker('footN')}</g>
      <g {...attach('footF')}>{marker('footF')}</g>
    </g>
  );
}
