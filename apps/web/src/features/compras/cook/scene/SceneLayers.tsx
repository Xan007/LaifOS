import type { CookLayer } from '@laifos/core';
import { Piece } from './Ingredients';
import { Grip } from './MotionParts';
import type { Scene } from './resolveScene';

function ObjectDrawing({ object, shapes }: Pick<CookLayer, 'object' | 'shapes'>) {
  switch (object) {
    case 'drawing': return <>{shapes?.map(({ path, fill, stroke, width }, index) =>
      <path key={index} d={path} fill={fill} stroke={stroke ?? 'none'} strokeWidth={width ?? 1.5}/>)}</>;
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
    case 'salt': return <g strokeWidth="1.4" fill="#fff9ec">
      <circle cx="-7" cy="3" r="3"/><circle cx="6" cy="7" r="3"/><circle cy="-6" r="3"/>
    </g>;
    case 'bubble': return <g stroke="#fbf7ec" strokeWidth="2.4">
      <circle r="11" fill="#bae6f4" fillOpacity=".45"/><path d="M-6 0Q-6-6 0-6" fill="none"/>
    </g>;
    case 'steam': return <path d="M-4 21Q8 11-1 1T3-21" stroke="currentColor" opacity=".35" fill="none"/>;
    default: return <Piece food={object}/>;
  }
}

export function SceneLayers({ layers, seconds }: Pick<Scene, 'layers' | 'seconds'>) {
  // Normalized coordinates leave room for a rotated, full-size object at every edge.
  return <g data-layers="" strokeWidth="3">
    {layers.map(({ object, frames, shapes, easing }, index) => {
      const curve = easing === 'snap' ? '.22 .78 .32 1' : '.42 0 .58 1';
      const timing = easing && easing !== 'linear' && frames.length > 1
        ? { calcMode: 'spline' as const, keySplines: frames.slice(1).map(() => curve).join(';') }
        : {};
      const duration = seconds + 's';
      const positions = frames.map(f => `${60 + f.x * 2.8} ${60 + f.y * .96}`);
      const turns = frames.map(f => f.turn ?? 0);
      const sizes = frames.map(f => f.size ?? 1);
      const opacities = frames.map(f => f.opacity ?? 1);
      const moves = frames.length > 1;
      return <g key={index} transform={`translate(${positions[0]})`} opacity={opacities[0]}>
        {moves && <>
          <animateTransform attributeName="transform" type="translate" values={positions.join(';')} {...timing} dur={duration} repeatCount="indefinite"/>
          <animate attributeName="opacity" values={opacities.join(';')} {...timing} dur={duration} repeatCount="indefinite"/>
        </>}
        <g transform={`rotate(${turns[0]})`}>
          {moves && <animateTransform attributeName="transform" type="rotate" values={turns.join(';')} {...timing} dur={duration} repeatCount="indefinite"/>}
          <g transform={`scale(${sizes[0]})`}>
            {moves && <animateTransform attributeName="transform" type="scale" values={sizes.join(';')} {...timing} dur={duration} repeatCount="indefinite"/>}
            <ObjectDrawing object={object} shapes={shapes}/>
          </g>
        </g>
      </g>;
    })}
  </g>;
}
