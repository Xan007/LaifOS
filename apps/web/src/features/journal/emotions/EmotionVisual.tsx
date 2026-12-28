import { memo, useId } from 'react';
import { findEmotionGuide, isUnsureEmotion } from '@laifos/core';
import './emotion-visual.css';

const shapes = {
  pebble: 'M13 70C13 51 30 28 51 29S89 49 88 69Q87 87 51 87T13 70Z',
  drop: 'M18 62Q18 41 42 20Q51 12 59 24C72 40 83 44 82 62Q81 88 50 88T18 62Z',
  ball: 'M17 55C15 35 30 20 50 20S83 34 83 55S70 87 50 87S18 76 17 55Z',
  triangle: 'M17 63L38 25Q49 6 62 26L84 65Q95 87 69 87H30Q4 87 17 63Z',
  jelly: 'M10 75Q11 65 20 61C29 56 20 36 50 36C78 36 72 58 82 63Q104 85 74 87H27Q9 87 10 75Z',
  block: 'M16 48Q15 28 34 27L65 25Q84 24 84 48L85 69Q86 87 65 87H33Q14 87 15 68Z',
  cloud: 'M22 82C3 73 12 52 21 49C15 33 34 22 42 29C50 11 75 23 74 38C91 37 96 57 85 65Q90 89 61 86Q47 94 36 84Q29 86 22 82Z',
  flare: 'M16 60Q4 47 21 42Q17 19 38 26Q50 7 62 26Q84 19 79 42Q97 46 84 61Q94 79 71 79Q66 94 51 85Q32 96 28 80Q7 82 16 60Z',
  flame: 'M17 70Q10 52 17 37Q20 32 32 43L45 21Q50 11 57 23L68 40Q88 20 84 49L85 65Q84 88 55 87Q22 90 17 70Z',
};

const eyes = {
  rest: 'M34 55q4 5 8 0m16 0q4 5 8 0',
  laugh: 'M33 55q5-9 10 0m14 0q5-9 10 0',
  dot: 'M39 52v5m22-5v5',
  tired: 'M34 56h8m16 0h8',
  tense: 'M35 51l7 5-7 4m30-9-7 5 7 4',
  mad: 'M33 50l9 4m16 0 9-4M40 54v4m20-4v4',
  sad: 'M33 49q6 0 9-5m16 0q3 5 9 5M39 55v3m22-3v3',
  wide: 'M39 50v8m22-8v8',
  unsure: 'M34 49l8-4m16 4h8M39 55v2m22-2v2',
};
const mouths = {
  smile: 'M46 62q4 5 8 0',
  laugh: 'M44 60h12q-6 15-12 0Z',
  sigh: 'M48 63a2 3 0 1 1 4 0a2 3 0 1 1-4 0',
  flat: 'M47 63h6',
  down: 'M46 65q4-5 8 0',
  wave: 'M44 64q3-5 6-1t6-1',
  slant: 'M47 64l6-2',
};

type Pose = readonly [keyof typeof shapes, keyof typeof eyes, keyof typeof mouths, string, number, number, string?];
const poses: Record<string, Pose> = {
  calma: ['pebble', 'rest', 'smile', 'breathe', 5, 1, 'ripples'],
  alivio: ['ball', 'rest', 'sigh', 'exhale', 3.8, -1, 'air'],
  esperanza: ['flare', 'dot', 'smile', 'rise', 3.6, -3, 'bubbles'],
  alegria: ['ball', 'laugh', 'laugh', 'bounce', 2.1, -2, 'rays'],
  curiosidad: ['triangle', 'wide', 'sigh', 'peek', 3.2, 4, 'question'],
  neutral: ['block', 'dot', 'flat', 'breathe', 4, 0],
  cansancio: ['pebble', 'tired', 'sigh', 'nod', 4.2, 6, 'sleep'],
  agotamiento: ['jelly', 'rest', 'flat', 'melt', 5.4, 9],
  tristeza: ['drop', 'sad', 'down', 'sigh', 4, 3, 'tear'],
  soledad: ['ball', 'dot', 'down', 'shrink', 5, 3, 'orbit'],
  desconexion: ['pebble', 'tired', 'flat', 'float', 4.8, 2, 'echo'],
  confusion: ['cloud', 'unsure', 'slant', 'wobble', 3.2, 2, 'coil'],
  culpa: ['drop', 'sad', 'slant', 'bow', 4.6, 5, 'hatch'],
  miedo: ['drop', 'wide', 'sigh', 'quiver', 2.1, -5, 'sweat'],
  ansiedad: ['triangle', 'wide', 'wave', 'quiver', 2.4, 4, 'sweat'],
  saturacion: ['cloud', 'tense', 'wave', 'squeeze', 2.8, 2, 'pressure'],
  frustracion: ['block', 'tense', 'down', 'rock', 2.6, 0, 'air'],
  enojo: ['flame', 'mad', 'down', 'stomp', 2.5, 2, 'steam'],
  duda: ['drop','unsure','slant','peek',3,1,'question'],
  aceptacion: ['pebble','rest','smile','breathe',4,1,'ripples'],
  determinacion: ['triangle','mad','smile','bounce',3,0],
  satisfaccion: ['ball','rest','smile','float',4,0,'rays'],
  prudencia: ['block','unsure','flat','peek',4,1],
  unsure: ['cloud', 'unsure', 'sigh', 'peek', 4.5, 1],
};

const effects: Record<string, string> = {
  pressure: 'M7 35l6-7-8-2 5-8M93 35l-6-7 8-2-5-8',
  question: 'M71 17c-1-9 14-10 13-2 0 5-7 5-7 10m0 6v.5',
  hatch: 'M16 38l5 7m1-11 5 7m-9-11 6 9',
  orbit: 'M12 75C-5 49 19 11 51 12S99 47 89 70',
  ripples: 'M16 84Q-2 89 25 93M84 84Q102 89 75 93',
  rays: 'M15 31l-6-5m15-4-3-8m62 16 6-6m-14-4 3-8',
  air: 'M81 61q14 1 12-6m-11 11 12 2',
  sleep: 'M68 27h9l-9 9h9m3-22h7l-7 7h7',
  echo: 'M12 54q-4 12 2 20m74-24q5 13 0 22',
  coil: 'M27 16C12 7 77 1 72 11S35 23 39 12Q42 6 57 12',
  steam: 'M18 27q-6-5-2-10t-2-8m67 18q-5-5-1-10t-1-8',
};

export const EmotionVisual = memo(function EmotionVisual({
  emotion, size = 112, className = '',
}: { emotion: string; size?: number; className?: string }) {
  const gradient = useId();
  const guide = findEmotionGuide(emotion);
  const id = guide?.id ?? (isUnsureEmotion(emotion) ? 'unsure' : 'custom');
  const hash = Array.from(emotion).reduce((n, ch) => (31 * n + ch.charCodeAt(0)) >>> 0, 0);
  const hue = guide?.motionProfile.hue ?? (id === 'unsure' ? 250 : hash % 360);
  const [shape, gaze, mouth, action, seconds, offset, effect] = poses[id] ??
    [(['ball', 'block', 'pebble'] as const)[hash % 3], 'dot', 'flat', 'breathe', 4, 1];
  const clip = gradient + '-outline';
  const duration = { animationDuration: seconds + 's' };
  const filled = mouth === 'sigh' || mouth === 'laugh';
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 100 100"
      className={`emotion-actor shrink-0 ${className}`} data-pose={id}
      style={{ color: `oklch(0.63 0.14 ${hue})` }}>
      <defs>
        <radialGradient id={gradient} cx="34%" cy="20%" r="85%">
          <stop stopColor={`oklch(0.91 0.085 ${hue + 12})`} />
          <stop offset=".74" stopColor={`oklch(0.8 0.14 ${hue})`} />
          <stop offset="1" stopColor={`oklch(0.72 0.15 ${hue - 9})`} />
        </radialGradient>
        <clipPath id={clip}><path d={shapes[shape]} /></clipPath>
      </defs>
      <g key={id} className="emotion-arrival" strokeLinecap="round" strokeLinejoin="round">
        <ellipse className="emotion-shadow" style={duration} cx="50" cy="88" rx="32" ry="4" fill="currentColor" opacity=".22" />
        {effect === 'orbit' && (
          <g className="emotion-orbit" style={duration}>
            <path d={effects.orbit} stroke="currentColor" strokeWidth="1" fill="none" opacity=".52" strokeDasharray="2 5" />
            <circle cx="73" cy="18" r="5" fill="currentColor" />
          </g>
        )}
        <g className="emotion-body" style={{ animationName: 'emotion-' + action, animationDuration: seconds + 's' }}>
          <path d={shapes[shape]} fill={`url(#${gradient})`} stroke="currentColor" strokeWidth=".8" />
          <g clipPath={'url(#' + clip + ')'}>
            <g className="emotion-liquid" style={duration} stroke="none">
              <path d="M-32 73 Q-11 63 16 74T64 74T112 74T160 74V110H-32Z"
                fill={'oklch(0.58 0.18 ' + (hue - 26) + ')'} opacity=".21" />
              <path d="M-32 81 Q-8 92 16 81T64 81T112 81T160 81V110H-32Z"
                fill={'oklch(0.96 0.1 ' + (hue + 30) + ')'} opacity=".42" />
              <circle cx="58" cy="78" r="2" fill="white" opacity=".44" />
              <circle cx="64" cy="74" r="1.25" fill="white" opacity=".62" />
            </g>
            <path d={shapes[shape]} transform="translate(2 1) scale(.96 .95)" fill="none"
              stroke="white" opacity=".26" strokeWidth="1.4" strokeDasharray="28 9 5 210"/>
            <path d={shape === 'triangle' || shape === 'flame' ? 'M42 36l3-5' :
              shape === 'jelly' ? 'M34 49q2-4 7-5' : 'M31 43q2-4 7-5'}
              fill="none" stroke="white" strokeWidth="4" opacity=".58" />
          </g>
          <g className="emotion-gaze">
            <g transform={`translate(0 ${offset})`}>
              <g className="emotion-face" fill="none" stroke="oklch(0.24 0.04 285)">
                <g stroke="oklch(0.69 0.18 24)" opacity=".44" strokeWidth="4">
                  <path d="M30 62h5m30 0h5" />
                </g>
                <g className="emotion-eyes">
                  <path d={eyes[gaze]} strokeWidth={gaze === 'dot' || gaze === 'wide' ? 5 : 3.2} />
                {(gaze === 'wide' || gaze === 'dot') && (
                  <path d="M38.5 52h.1m21.9 0h.1" stroke="white" strokeWidth="1.6" opacity=".9" />
                )}
                </g>
                <path className="emotion-mouth" style={duration} d={mouths[mouth]} strokeWidth="2.6" fill={filled ? 'oklch(0.24 0.04 285)' : 'none'} />
                {mouth === 'laugh' && <path d="M48 65q2-2 4 0" stroke="oklch(.79 .15 20)" strokeWidth="2" />}
                {effect === 'tear' && <path className="emotion-tear" d="M38 60q-8 12 0 12t0-12" stroke="none" fill="oklch(0.95 0.04 210)" />}
              </g>
            </g>
          </g>
        </g>
        {effect && !['tear', 'orbit'].includes(effect) && <g className={'emotion-effect fx-' + effect} style={duration}>
          {effect === 'bubbles' && (
            <g fill="currentColor">
              <circle cx="14" cy="26" r="3" /><circle cx="22" cy="14" r="1.8" /><circle cx="85" cy="20" r="4" />
            </g>
          )}
          {effect === 'sweat'
            ? <path d="M76 19q-9 14 0 14t0-14" fill="oklch(0.73 0.12 225)" />
            : effects[effect] && <path d={effects[effect]} fill="none" stroke="currentColor" strokeWidth="2.8" />}
        </g>}
      </g>
    </svg>
  );
});
