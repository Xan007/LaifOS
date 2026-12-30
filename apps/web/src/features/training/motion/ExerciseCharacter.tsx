import { useImperativeHandle, useRef, type Ref } from 'react';
import { footPose } from './footPose';
import type { ExerciseMotionSpec, Pt, SolvedPose } from './types';

const skin = 'color-mix(in oklab, oklch(88% 0.048 60) 85%, var(--ink))';
const hair = 'oklch(34% calc(0.08 * var(--chroma-a)) var(--hue-a))';
const shorts = 'color-mix(in oklab, var(--accent) 34%, oklch(33% calc(0.06 * var(--chroma-a)) var(--hue-a)))';
const shirt = 'var(--accent)';
const shoe = 'oklch(94% calc(0.03 * var(--chroma-a)) var(--hue-a))';

function angle(a: Pt, b: Pt) {
  return Math.atan2(a[0] - b[0], b[1] - a[1]) * 180 / Math.PI;
}

function segment(a: Pt, b: Pt, length = 20) {
  const scale = Math.hypot(b[0] - a[0], b[1] - a[1]) / length;
  return `translate(${a}) rotate(${angle(a, b)}) scale(1 ${scale})`;
}

function transforms(p: SolvedPose, spec: ExerciseMotionSpec) {
  const facing = spec.facing ?? (spec.id === 'ex-band-row' ? -1 : 1);
  const shoeMarker = ({ contact, ankle }: ReturnType<typeof footPose>) =>
    `translate(${ankle[0] * 0.7 + contact[0] * 0.3} ${ankle[1] * 0.7 + contact[1] * 0.3})`;
  const near = footPose(spec, p, 'N');
  const far = footPose(spec, p, 'F');
  const shoePose = ({ ankle, tilt }: typeof near) =>
    `translate(${ankle}) rotate(${tilt}) scale(${facing} 1)`;
  return {
    torso: spec.dimFrontLegs
      ? `matrix(1 0 ${(p.hipCenter[0] - p.shoulderCenter[0]) / 30} ${(p.hipCenter[1] - p.shoulderCenter[1]) / 30} ${p.shoulderCenter.join(' ')})`
      : segment(p.shoulderCenter, p.hipCenter, 30),
    neck: segment(p.shoulderCenter, p.head),
    head: `translate(${p.head}) rotate(${angle(p.head, p.shoulderCenter)}) scale(${facing} 1)`,
    thighN: segment(p.hipN, p.kneeN),
    thighF: segment(p.hipF, p.kneeF),
    shinN: segment(p.kneeN, near.ankle),
    shinF: segment(p.kneeF, far.ankle),
    shoeN: shoePose(near),
    shoeF: shoePose(far),
    armN: segment(p.shoulderN, p.elbowN),
    armF: segment(p.shoulderF, p.elbowF),
    forearmN: segment(p.elbowN, p.handN),
    forearmF: segment(p.elbowF, p.handF),
    handN: `translate(${p.handN})`,
    handF: `translate(${p.handF})`,
    footN: shoeMarker(near),
    footF: shoeMarker(far),
    elbowN: `translate(${p.elbowN})`,
    kneeN: `translate(${p.kneeN})`,
  };
}

type Part = keyof ReturnType<typeof transforms>;
export type CharacterHandle = { draw: (pose: SolvedPose) => void };

export function ExerciseCharacter({ spec, pose, ref }: {
  spec: ExerciseMotionSpec;
  pose: SolvedPose;
  ref: Ref<CharacterHandle>;
}) {
  const front = spec.view === 'front';
  const frontShoes = spec.frontShoes ?? (front && spec.id !== 'ex-side-plank');
  const parts = useRef<Partial<Record<Part, SVGGElement | null>>>({});
  const initial = transforms(pose, spec);
  const attach = (part: Part) => ({
    ref: (node: SVGGElement | null) => { parts.current[part] = node; },
    transform: initial[part],
  });
  useImperativeHandle(ref, () => ({
    draw(next) {
      const values = transforms(next, spec);
      for (const key of Object.keys(values) as Part[]) {
        parts.current[key]?.setAttribute('transform', values[key]);
      }
    },
  }), [spec]);

  const marker = (key: NonNullable<ExerciseMotionSpec['contactAccents']>[number]) =>
    spec.contactAccents?.includes(key) && (
      <circle r={key.startsWith('foot') ? 1.35 : 1.9} fill={shirt} stroke="var(--bg-canvas)" strokeWidth="0.8" />
    );

  function leg(side: 'N' | 'F') {
    return (
      <g opacity={spec.dimFrontLegs ? 0.55 : side === 'F' && !front ? 0.64 : 1}>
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
      <g opacity={side === 'F' && !front && !spec.brightFarArm ? 0.66 : 1}>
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

  return (
    <g aria-hidden="true" strokeLinejoin="round">
      {leg('F')}
      {front && leg('N')}
      {arm('F')}
      <g {...attach('neck')}>
        <path stroke={skin} strokeWidth="5" d="M0 0 V20" />
        {spec.dimFrontLegs && (
          <path fill={shirt} d="M-10 0 Q-10 8 -4 8 H4 Q10 8 10 0 L6 -2 H-6Z" />
        )}
      </g>
      <g {...attach('torso')}>
        <path fill={shorts} d="M-6 22 H6 V30 Q0 35 -6 30Z" />
        <path
          fill={shirt}
          transform={front ? 'scale(1.56 1)' : undefined}
          d="M-6 0 Q-5 -4 0 -4 Q6 -4 6 0 Q7 7 5 15 L5.8 24 Q0 25 -5.8 24 Q-5 16 -6 9Z"
        />
        <path fill={shorts} opacity=".23" d="M-5.9 4 Q-3 12 -2 22 L5 24 H-5.8 Q-5 16 -5.9 4" />
      </g>
      {!front && leg('N')}
      <g {...attach('head')}>
        <path fill={skin} d="M-6 0 A6.2 6.2 0 1 1 6.4 0 Q6.6 6.4 1 6.4 Q-6 6 -6 0" />
        <path fill={hair} d="M-5 4 Q-9 1 -6 -5 Q-4 -8 0 -7 Q5 -9 7 -5 Q8 -2 4 -2 Q0 -1 -3 -2 L-4 3Z" />
        <path fill={shirt} d="M-6.8 -3 Q0 -4 6.5 -3 L6.5 -1.5 Q0 -2.3 -6.8 -1Z" />
        <circle cx="-4" cy="1.7" r="1.5" fill={skin} />
        <ellipse cx={front ? 2.8 : 4.2} cy=".8" rx=".8" ry="1.2" fill={hair} />
        {front && <ellipse cx="-2.8" cy=".8" rx=".8" ry="1.2" fill={hair} />}
      </g>
      {arm('N')}
      <g {...attach('elbowN')}>{marker('elbowN')}</g>
      <g {...attach('kneeN')}>{marker('kneeN')}</g>
      <g {...attach('footN')}>{marker('footN')}</g>
      <g {...attach('footF')}>{marker('footF')}</g>
    </g>
  );
}
