import type { Scene } from './resolveScene';
import { colors } from './Ingredients';
import { Bubbles } from './MotionParts';
import { FINISH_KEY_TIMES, FINISH_SPLINES, mixHex } from './colorMix';

export function FinishOverlay({ scene, y }: { scene: Scene; y: number }) {
  const { fromFinish, toFinish, seconds, tint, food } = scene;
  const dur = `${seconds}s`;
  const transitioning = fromFinish !== toFinish;
  const active = transitioning ? toFinish : fromFinish;
  const baseColor = tint ?? (food ? colors[food] : '#ffe486');

  if (!transitioning) {
    if (active === 'bubbling' || active === 'foamy') {
      return <Bubbles y={y} quiet={scene.pace === 'gentle'}/>;
    }
    if (active === 'melted') {
      return <path d={`M144 ${y}q20-12 42-4t34-4t35 5q-1 12-13 9t-14 9t-17-5t-30 0t-37-10Z`}
        fill={mixHex(baseColor, '#ffe896', 0.45)} stroke="#dca24a" strokeWidth="2">
        <animate attributeName="opacity" values=".48;1;.48" dur="3s" repeatCount="indefinite"/>
      </path>;
    }
    if (active !== 'golden') return null;
    return <g transform={`translate(200 ${y})`} stroke="#9f4f27" strokeWidth="4">
      <animate attributeName="opacity" values=".3;1;.3" dur="3.6s" repeatCount="indefinite"/>
      <path d="M-12 3l6-8M-2 5l6-8M8 5l6-8"/>
    </g>;
  }

  if (toFinish === 'golden') {
    return <g transform={`translate(200 ${y})`} opacity="0">
      <animate data-shot-dur="" attributeName="opacity" values="0;1;1;0"
        keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
      <path d="M-24 12Q0 22 24 12Q18 22 0 22Q-18 22-24 12Z" fill="#a95224" opacity=".48" stroke="none"/>
      <path d="M-14 3l6-8M-2 5l6-8M10 4l6-8" stroke="#9f4f27" strokeWidth="3.8" fill="none"/>
    </g>;
  }

  if (toFinish === 'melted') {
    const pool = mixHex(baseColor, '#ffe896', 0.45);
    return <g transform={`translate(200 ${y + 6})`} opacity="0">
      <animate data-shot-dur="" attributeName="opacity" values="0;.95;.95;0"
        keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
      <g>
        <animateTransform data-shot-dur="" attributeName="transform" type="scale"
          values=".45 .55;1.08 1;1.08 1;.45 .55" keyTimes={FINISH_KEY_TIMES} calcMode="spline"
          keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
        <path d="M-54 0q18-10 38-3t34-3t36 4q-2 12-14 9t-16 8t-18-4t-28 0t-32-11Z"
          fill={pool} stroke="#dca24a" strokeWidth="2.1"/>
        <path d="M-28 0q12-4 22-1" stroke="#fffbe0" strokeWidth="3.2" fill="none" opacity=".82"/>
      </g>
    </g>;
  }

  if (toFinish === 'foamy') {
    return <g opacity="0">
      <animate data-shot-dur="" attributeName="opacity" values="0;1;1;0"
        keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
      <g fill="#fff9ec" stroke="#e4d6b7" strokeWidth="1.9">
        <circle cx="164" cy={y - 2} r="10"/><circle cx="184" cy={y - 7} r="12"/>
        <circle cx="206" cy={y - 5} r="11"/><circle cx="228" cy={y - 2} r="10"/>
      </g>
      <Bubbles y={y - 4} quiet/>
    </g>;
  }

  if (toFinish === 'bubbling') {
    return <g opacity="0">
      <animate data-shot-dur="" attributeName="opacity" values="0;1;1;0"
        keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
      <Bubbles y={y} quiet={scene.pace === 'gentle'}/>
    </g>;
  }

  return null;
}

export { FinishOverlay as Finish };
