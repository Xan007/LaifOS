import type { CookLayer, CookShape } from '@laifos/core';
import { Piece } from './Ingredients';
import { Grip } from './MotionParts';
import { defaultAnchorForScene, expandHeldTimeline, resolveLayerAnimation } from './motionPresets';
import type { Scene } from './resolveScene';

function renderCookShape(shape: CookShape, index: number) {
  if (shape.type === 'circle') {
    return <circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r}
      fill={shape.fill} stroke={shape.stroke ?? 'none'} strokeWidth={shape.width ?? 1.5}/>;
  }
  if (shape.type === 'ellipse') {
    return <ellipse key={index} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry}
      fill={shape.fill} stroke={shape.stroke ?? 'none'} strokeWidth={shape.width ?? 1.5}/>;
  }
  if (shape.type === 'rect') {
    return <rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.rx ?? 0}
      fill={shape.fill} stroke={shape.stroke ?? 'none'} strokeWidth={shape.width ?? 1.5}/>;
  }
  if (shape.type === 'line') {
    return <line key={index} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2}
      fill="none" stroke={shape.stroke} strokeWidth={shape.width ?? 1.5}/>;
  }
  return <path key={index} d={shape.path} fill={shape.fill}
    stroke={shape.stroke ?? 'none'} strokeWidth={shape.width ?? 1.5}/>;
}

function ObjectDrawing({ object, shapes, tint }: Pick<CookLayer, 'object' | 'shapes' | 'tint'>) {
  switch (object) {
    case 'drawing': return <>{shapes?.map((shape, index) => renderCookShape(shape, index))}</>;
    case 'hand': return <g transform="scale(.76) translate(-20 0)"><Grip hand="right"/></g>;
    case 'knife': return <>
      <path fill="#d1e8ed" d="M-33-5H9V10Q-23 15-33-5Z"/>
      <rect x="5" y="-9" width="29" height="12" rx="5" fill="#528f84"/>
    </>;
    case 'spoon': return <>
      <path d="M-16 0H30" strokeWidth="11"/>
      <path d="M-16 0H30" stroke="#e7a669" strokeWidth="6"/>
      <ellipse cx="-20" rx="14" ry="10" fill="#e7a669"/>
    </>;
    case 'fork': return <g transform="rotate(-90)">
      <path d="M-14 0H26" stroke="#573748" strokeWidth="9"/>
      <path d="M-14 0H26" stroke="#c77842" strokeWidth="5"/>
      <rect x="-26" y="-8" width="14" height="16" rx="5" fill="#d1e8ed"/>
      <path d="M-26 -5H-39M-26 -1.5H-39M-26 2H-39M-26 5.5H-39" stroke="#d1e8ed" strokeWidth="2.8"/>
    </g>;
    case 'spatula': return <>
      <path d="M-8 0H28" stroke="#573748" strokeWidth="8"/>
      <path d="M-8 0H28" stroke="#c77842" strokeWidth="4.4"/>
      <rect x="-32" y="-11" width="26" height="22" rx="4" fill="#d1e8ed"/>
      <path d="M-26 -4H-12M-26 4H-12" stroke="#587595" strokeWidth="2.2"/>
    </>;
    case 'whisk': return <g transform="rotate(32)" stroke="#59636c" strokeWidth="2.2">
      <ellipse cy="16" rx="14" ry="22" fill="none"/>
      <ellipse cy="16" rx="6.5" ry="22" fill="none"/>
      <rect x="-6" y="-34" width="12" height="32" rx="6" fill="#e58a52" stroke="#573748"/>
    </g>;
    case 'salt': return <g strokeWidth="1.4" fill={tint ?? '#fff9ec'}>
      <circle cx="-7" cy="3" r="3"/><circle cx="6" cy="7" r="3"/><circle cy="-6" r="3"/>
    </g>;
    case 'bubble': return <g stroke="#fbf7ec" strokeWidth="2.4">
      <circle r="11" fill="#bae6f4" fillOpacity=".45"/><path d="M-6 0Q-6-6 0-6" fill="none"/>
    </g>;
    case 'steam': return <path d="M-4 21Q8 11-1 1T3-21" stroke="currentColor" opacity=".35" fill="none"/>;
    default: return <Piece food={object} tint={tint}/>;
  }
}

export function SceneLayers({
  layers, seconds, action, vessel, surface,
}: Pick<Scene, 'layers' | 'seconds' | 'action' | 'vessel' | 'surface'>) {
  const fallbackAnchor = defaultAnchorForScene(action, vessel, surface);
  return <g data-layers="" strokeWidth="3">
    {layers.map((layer, index) => {
      const { frames, easing } = resolveLayerAnimation(layer, fallbackAnchor);
      const track = expandHeldTimeline(frames, easing);
      const duration = seconds + 's';
      const timing = {
        calcMode: track.calcMode,
        ...(track.keyTimes ? { keyTimes: track.keyTimes } : {}),
        ...(track.keySplines ? { keySplines: track.keySplines } : {}),
      };
      const startPos = `${60 + track.initial.x * 2.8} ${60 + track.initial.y * 0.96}`;
      return <g key={index} transform={`translate(${startPos})`} opacity={track.initial.opacity}>
        {track.moves && <>
          <animateTransform attributeName="transform" type="translate" values={track.positions} {...timing} dur={duration} repeatCount="indefinite"/>
          <animate attributeName="opacity" values={track.opacities} {...timing} dur={duration} repeatCount="indefinite"/>
        </>}
        <g transform={`rotate(${track.initial.turn})`}>
          {track.moves && <animateTransform attributeName="transform" type="rotate" values={track.turns} {...timing} dur={duration} repeatCount="indefinite"/>}
          <g transform={`scale(${track.initial.sx} ${track.initial.sy})`}>
            {track.moves && <animateTransform attributeName="transform" type="scale" values={track.scales} {...timing} dur={duration} repeatCount="indefinite"/>}
            <ObjectDrawing object={layer.object} shapes={layer.shapes} tint={layer.tint}/>
          </g>
        </g>
      </g>;
    })}
  </g>;
}
