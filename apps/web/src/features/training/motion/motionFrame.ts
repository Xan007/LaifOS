import { evaluateMotionFrame } from './kinematics';
import type { ExerciseMotionSpec, MotionShape, Pt, SolvedPose } from './types';

const PATH_TOKEN_RE = /[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

function pathPoints(d: string): Pt[] {
  const tokens = d.match(PATH_TOKEN_RE);
  if (!tokens) return [];
  const pts: Pt[] = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const num = () => Number(tokens[i++]);
  const isCmd = (tok: string | undefined) => Boolean(tok && /^[A-Za-z]$/.test(tok));

  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++]!;
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'Z') {
      cx = sx;
      cy = sy;
      pts.push([cx, cy]);
      cmd = '';
      continue;
    }
    if (upper === 'M' || upper === 'L' || upper === 'T') {
      if (i + 1 >= tokens.length) break;
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      cx = x;
      cy = y;
      if (upper === 'M') {
        sx = x;
        sy = y;
        cmd = rel ? 'l' : 'L';
      }
      pts.push([cx, cy]);
      continue;
    }
    if (upper === 'H') {
      if (i >= tokens.length) break;
      cx = num() + (rel ? cx : 0);
      pts.push([cx, cy]);
      continue;
    }
    if (upper === 'V') {
      if (i >= tokens.length) break;
      cy = num() + (rel ? cy : 0);
      pts.push([cx, cy]);
      continue;
    }
    if (upper === 'Q' || upper === 'S') {
      if (i + 3 >= tokens.length) break;
      const x1 = num() + (rel ? cx : 0);
      const y1 = num() + (rel ? cy : 0);
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      pts.push([x1, y1], [x, y]);
      cx = x;
      cy = y;
      continue;
    }
    if (upper === 'C') {
      if (i + 5 >= tokens.length) break;
      const x1 = num() + (rel ? cx : 0);
      const y1 = num() + (rel ? cy : 0);
      const x2 = num() + (rel ? cx : 0);
      const y2 = num() + (rel ? cy : 0);
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      pts.push([x1, y1], [x2, y2], [x, y]);
      cx = x;
      cy = y;
      continue;
    }
    if (upper === 'A') {
      if (i + 6 >= tokens.length) break;
      i += 5; // skip rx, ry, x-axis-rotation, large-arc-flag, sweep-flag
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      cx = x;
      cy = y;
      pts.push([cx, cy]);
      continue;
    }
    break;
  }

  return pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
}

function shapePoints(shape: MotionShape): Pt[] {
  switch (shape.type) {
    case 'line':
      return [[shape.x1, shape.y1], [shape.x2, shape.y2]];
    case 'rect':
      return [[shape.x, shape.y], [shape.x + shape.w, shape.y + shape.h]];
    case 'circle':
      return [[shape.cx - shape.r, shape.cy - shape.r], [shape.cx + shape.r, shape.cy + shape.r]];
    case 'ellipse':
      return [[shape.cx - shape.rx, shape.cy - shape.ry], [shape.cx + shape.rx, shape.cy + shape.ry]];
    case 'polyline':
      return shape.points;
    case 'path':
      return pathPoints(shape.d);
    case 'label': {
      const halfW = shape.text.length * 2.4;
      return [[shape.x - halfW, shape.y - 8], [shape.x + halfW, shape.y + 2]];
    }
  }
}

function transformPt(pt: Pt, origin: Pt, angleRad: number): Pt {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return [
    origin[0] + pt[0] * cos - pt[1] * sin,
    origin[1] + pt[0] * sin + pt[1] * cos,
  ];
}

// Keep the camera fixed through both sides of a repetition, including free-limb arcs.
export function motionViewBox(spec: ExerciseMotionSpec): string {
  const frames: SolvedPose[] = [];
  const points: Pt[] = [];
  for (let i = 0; i < 24; i++) {
    const pose = evaluateMotionFrame(spec, i / 24);
    frames.push(pose);
    points.push(...Object.values(pose));
  }
  for (const guide of spec.guides ?? []) {
    if (guide.kind === 'diamondInset') {
      points.push([guide.x - 15, guide.y - 15], [guide.x + 15, guide.y + 15]);
    } else if (guide.kind === 'dot') points.push(guide.at);
    else points.push(guide.from, guide.to);
  }
  for (const prop of spec.props) {
    switch (prop.kind) {
      case 'floor': points.push([130, prop.y ?? 136]); break;
      case 'bar': points.push([prop.x1, prop.y], [prop.x2, prop.y]); break;
      case 'band': points.push(prop.anchor); break;
      case 'tether':
        if (typeof prop.from !== 'string') points.push(prop.from);
        if (typeof prop.to !== 'string') points.push(prop.to);
        break;
      case 'custom': {
        const localPts = prop.shapes.flatMap(shapePoints);
        if (!prop.attachTo || prop.attachTo === 'stage') {
          points.push(...localPts);
        } else {
          for (let i = 0; i < frames.length; i += 3) {
            const pose = frames[i]!;
            const origin = pose[prop.attachTo];
            const angleRad = prop.rotateWith
              ? Math.atan2(pose[prop.rotateWith][1] - origin[1], pose[prop.rotateWith][0] - origin[0])
              : 0;
            for (const pt of localPts) {
              points.push(transformPt(pt, origin, angleRad));
            }
          }
        }
        break;
      }
      case 'wall': points.push([prop.x + (prop.side === 'left' ? -14 : 14), 136]); break;
      case 'frame': points.push([prop.x, prop.yTop ?? 30]); break;
      default: points.push([prop.x, prop.y], [prop.x + prop.w, 136]);
    }
  }
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const frameHeight = Math.max(84, height + 24, (width + 24) * 0.6);
  const frameWidth = frameHeight / 0.6;
  return [left + (width - frameWidth) / 2, top + (height - frameHeight) / 2, frameWidth, frameHeight].join(' ');
}
