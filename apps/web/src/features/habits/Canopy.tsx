import { beats, SPRING_GENTLE, timing } from '../../lib/motion';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Leaf } from 'lucide-react';
import type { HabitRoot } from '@laifos/core';
import type { Habit } from './types';
import { color, leaves } from './leaves';

// Branch tips alternate sides to distribute consecutive days across the canopy.
const tips = [
  [178,45,-12],[94,102,-56],[255,78,42],[133,68,-35],[294,136,60],
  [63,148,-60],[211,55,23],[118,140,-34],[237,121,24],[157,108,-8],
  [272,161,44],[76,73,-40],[311,99,70],[143,40,-26],[221,150,20],
  [47,110,-74],[198,94,8],[273,46,37],[104,173,-64],[247,185,55],
];

// Use the local calendar day so backfilling or undoing another day never moves a leaf.
function bud(date: string) {
  const local = new Date(date);
  const day = Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
  const [x, y, angle] = tips[Math.abs(day) % tips.length];
  const turn = Math.floor(day / tips.length) * 2.39996 + angle;
  const radius = 14 + 11 * Math.cos(day * 1.81);
  const dx = Math.cos(turn) * radius;
  const dy = Math.sin(turn) * radius;
  const scale = .85 + .14 * Math.sin(day * 2.31);
  const rotation = angle + Math.sin(turn) * 68;
  return {
    stem: `M${x} ${y}l${dx} ${dy}`,
    transform: `translate(${x + dx} ${y + dy}) rotate(${rotation}) scale(${scale})`,
  };
}

interface DrawnRoot {
  root: HabitRoot;
  d: string;
  tipX: number;
  tipY: number;
  width: number;
}

// Deterministic organic root layout under the ground line so each friction & experiment grows downward.
function buildRootGeometry(roots: readonly HabitRoot[]): DrawnRoot[] {
  if (!roots.length) return [];
  const byId = new Map(roots.map((r) => [r.id, r]));
  const drawn = new Map<string, DrawnRoot>();
  const anchors = [
    { startX: 170, dx: -52, dy: 42 },
    { startX: 190, dx: 54, dy: 40 },
    { startX: 180, dx: -16, dy: 56 },
    { startX: 183, dx: 22, dy: 52 },
    { startX: 162, dx: -92, dy: 34 },
    { startX: 198, dx: 92, dy: 36 },
  ];
  let topIndex = 0;
  let childCount = new Map<string, number>();

  for (const root of roots) {
    const parent = root.parentId && root.parentId !== root.id && byId.has(root.parentId)
      ? drawn.get(root.parentId)
      : undefined;

    if (!parent) {
      const slot = anchors[topIndex % anchors.length];
      const depthLayer = Math.floor(topIndex / anchors.length);
      topIndex += 1;
      const side = slot.dx >= 0 ? 1 : -1;
      const spread = slot.dx + side * depthLayer * 14;
      const drop = slot.dy + depthLayer * 10;
      const endX = Math.max(36, Math.min(324, slot.startX + spread));
      const endY = Math.min(322, 244 + drop);
      const ctrlX = slot.startX + spread * 0.45;
      const ctrlY = 244 + drop * 0.42;
      drawn.set(root.id, {
        root,
        d: `M${slot.startX} 244 Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 2.6,
      });
    } else {
      const siblingIdx = childCount.get(parent.root.id) ?? 0;
      childCount.set(parent.root.id, siblingIdx + 1);
      const side = (parent.tipX >= 180 ? 1 : -1) * (siblingIdx % 2 === 0 ? 1 : -1);
      const dx = side * (22 + (siblingIdx % 3) * 10);
      const dy = 20 + (siblingIdx % 2) * 8;
      const endX = Math.max(34, Math.min(326, parent.tipX + dx));
      const endY = Math.min(326, parent.tipY + dy);
      const ctrlX = parent.tipX + dx * 0.3;
      const ctrlY = parent.tipY + dy * 0.72;
      drawn.set(root.id, {
        root,
        d: `M${parent.tipX} ${parent.tipY} Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 1.7,
      });
    }
  }
  return [...drawn.values()];
}

export function Canopy({
  habit,
  selectedDate,
  onSelectLeaf,
  selectedRootId,
  onSelectRoot,
  showRoots = true,
  highlightDate,
  highlightDelay = 0,
  showCaption = true,
}: {
  habit: Habit;
  selectedDate?: string;
  onSelectLeaf?: (date: string) => void;
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  showRoots?: boolean;
  highlightDate?: string;
  highlightDelay?: number;
  showCaption?: boolean;
}) {
  const foliage = leaves(habit).map(leaf => ({ ...leaf, ...bud(leaf.date) }));
  const roots = showRoots ? (habit.roots ?? []) : [];
  const drawnRoots = showRoots ? buildRootGeometry(roots) : [];
  const hasRoots = showRoots && drawnRoots.length > 0;
  const negativeTotal = Object.values(habit.log).reduce(
    (sum, marks) => sum + marks.filter(m => m === 'neg').length,
    0,
  );
  const reduce = useReducedMotion();
  const viewBox = hasRoots ? '0 -15 360 348' : '0 -15 360 270';

  return (
    <figure className="relative">
      <svg
        viewBox={viewBox}
        className={`mx-auto w-full ${hasRoots ? 'h-64 sm:h-76' : 'h-52 sm:h-64'}`}
        role="img"
        aria-label={`Árbol con ${foliage.length} ${foliage.length === 1 ? 'hoja' : 'hojas'} y ${roots.length} ${roots.length === 1 ? 'raíz' : 'raíces'}`}
      >
        {/* Underground roots growing beneath the soil line */}
        {hasRoots && (
          <g aria-label="Raíces subterráneas">
            {drawnRoots.map(({ root, d, tipX, tipY, width }) => {
              const isSelected = selectedRootId === root.id;
              const isWorking = root.status === 'working';
              const isCrossed = root.status === 'crossed';
              const stroke = isWorking
                ? color(habit, 'full')
                : 'color-mix(in oklab, var(--ink) 42%, oklch(52% .08 58))';
              return (
                <g
                  key={root.id}
                  onClick={onSelectRoot ? () => onSelectRoot(root.id) : undefined}
                  role={onSelectRoot ? 'button' : undefined}
                  tabIndex={onSelectRoot ? 0 : undefined}
                  aria-label={onSelectRoot ? `Raíz: ${root.text}` : undefined}
                  onKeyDown={onSelectRoot ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRoot(root.id);
                    }
                  } : undefined}
                  className={onSelectRoot ? 'cursor-pointer focus:outline-none' : undefined}
                >
                  <title>{root.text}</title>
                  <motion.path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? width + 1.2 : width}
                    strokeLinecap="round"
                    strokeDasharray={isCrossed ? '4 4' : undefined}
                    initial={reduce ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: isSelected ? 1 : isCrossed ? 0.42 : 0.85 }}
                    transition={reduce ? { duration: 0 } : SPRING_GENTLE}
                  />
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={isSelected ? 4.2 : isWorking ? 3.2 : 2.3}
                    fill={isWorking ? color(habit, 'full') : stroke}
                    opacity={isSelected ? 1 : isCrossed ? 0.45 : 0.85}
                  />
                </g>
              );
            })}
          </g>
        )}

        <g fill="color-mix(in oklab, var(--ink) 48%, oklch(55% .08 58))">
          <path d="M150 244 Q174 240 173 215 C173 185 164 167 175 131 Q185 107 173 73
            Q191 103 181 139 C174 168 188 190 185 215 Q183 239 211 244 Q180 240 150 244"/>
          <path d="M178 205 Q165 173 129 163 Q89 152 74 125 Q101 151 134 157 Q163 163 178 188
            M177 171 Q188 143 220 131 Q257 118 273 88 Q262 118 225 135 Q195 147 177 187
            M176 152 Q172 129 142 113 Q116 100 110 77 Q121 99 144 109 Q170 120 179 137
            M182 219 Q183 191 221 180 Q257 171 270 148 Q261 172 224 184 Q195 192 182 219"/>
          <g stroke="currentColor" className="text-[color-mix(in_oklab,var(--ink)_48%,oklch(55%_.08_58))]"
            fill="none" strokeWidth="2.1" strokeLinecap="round">
            <path d="M178 87 Q172 68 178 45 M176 72 Q151 60 143 40 M180 99 Q205 80 211 55
              M128 104 Q135 92 133 68 M113 82 Q95 80 76 73 M142 111 Q108 117 94 102
              M104 113 Q71 104 47 110 M177 138 Q155 126 157 108 M97 145 Q78 143 63 148
              M139 162 Q123 157 118 140 M153 171 Q132 180 104 173
              M198 144 Q197 121 198 94 M222 133 Q237 130 237 121 M239 125 Q239 95 255 78
              M249 85 Q251 63 273 46 M254 115 Q281 119 311 99 M270 149 Q282 137 294 136
              M256 165 Q262 165 272 161 M207 187 Q223 172 221 150 M218 183 Q231 187 247 185"/>
          </g>
        </g>
        <path d="M67 245 Q161 238 293 245 M115 249 Q182 245 243 249" stroke="var(--ink-faint)" opacity=".48" fill="none"/>
        <g stroke="color-mix(in oklab, var(--ink) 48%, oklch(55% .08 58))" strokeWidth="1.2">
          {foliage.map(({ date, stem }) => <path key={date} d={stem}/>)}
        </g>
        <AnimatePresence initial={false}>
          {foliage.map(({ date, type, transform }) => {
            const isSelected = selectedDate === date;
            const isHighlighted = highlightDate === date;
            const leafColor = color(habit, type);
            return (
            <g
              key={date}
              transform={transform}
              onClick={onSelectLeaf ? () => onSelectLeaf(date) : undefined}
              onKeyDown={onSelectLeaf ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectLeaf(date);
                }
              } : undefined}
              role={onSelectLeaf ? 'button' : undefined}
              tabIndex={onSelectLeaf ? 0 : undefined}
              aria-label={onSelectLeaf ? `${new Date(date).toLocaleDateString('es')} ${type === 'full' ? 'Completa' : 'Mínima'}` : undefined}
              className={onSelectLeaf ? 'cursor-pointer focus:outline-none focus-visible:opacity-80' : undefined}
            >
              <title>{new Date(date).toLocaleDateString('es')} — {type === 'full' ? 'Completa' : 'Mínima'}</title>
              {isHighlighted && !reduce && (
                <motion.circle
                  key={`ring-${date}-${type}`}
                  cx={0}
                  cy={-12}
                  r={14}
                  fill="none"
                  stroke={leafColor}
                  strokeWidth={2}
                  style={{ transformOrigin: '0px -12px' }}
                  initial={{ scale: 0.45, opacity: 0 }}
                  animate={{ scale: [0.45, 1.95], opacity: [0.7, 0] }}
                  transition={{ duration: 0.52, delay: highlightDelay, ease: 'easeOut' }}
                />
              )}
              <motion.g
                key={isHighlighted ? `sprout-${date}-${type}` : undefined}
                style={{ transformOrigin: '50% 100%', transformBox: 'fill-box' }}
                initial={reduce ? false : isHighlighted ? { opacity: 0, scale: 0, rotate: -22 } : { opacity: 0, scale: .9, rotate: -18 }}
                animate={reduce ? { opacity: 1 } : isHighlighted ? {
                  opacity: 1,
                  scale: [0, 1.18, 1],
                  rotate: [-22, 10, -3, 0],
                } : {
                  opacity: 1, scale: isSelected ? 1.2 : [.9, 1.28, 1], rotate: [-18, 9, -4, 1, 0],
                }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0, transition: { duration: 0.18, ease: 'easeIn' } }}
                transition={isHighlighted
                  ? { duration: 0.36, delay: highlightDelay, times: [0, 0.62, 1], ease: [0.22, 1, 0.36, 1] }
                  : { opacity: timing.quick, scale: beats.tap, rotate: beats.reaction }}
              >
                <path
                  fill={leafColor}
                  stroke={isSelected ? 'var(--ink)' : 'none'}
                  strokeWidth={isSelected ? 1.8 : 0}
                  d="M0 2 C-13 -4 -11 -17 1 -28 C10 -15 14 -6 0 2"
                />
                <path d="M0 1 Q-2 -7 1 -20" fill="none" stroke="var(--bg-canvas)" opacity=".55"/>
              </motion.g>
            </g>
            );
          })}
        </AnimatePresence>
      </svg>
      {showCaption && <figcaption className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-[var(--ink-soft)]">
        {(['full','minimal'] as const).map(type => {
          const count = foliage.filter(l => l.type === type).length;
          return <span key={type} className="flex items-center gap-1.5">
            <Leaf size={14} color={color(habit,type)} fill={color(habit,type)} />
            {count} {type === 'full' ? 'completa' : 'mínima'}{count === 1 ? '' : 's'}
          </span>;
        })}
        {showRoots && roots.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: 'color-mix(in oklab, var(--ink) 45%, oklch(52% .08 58))' }}
              aria-hidden="true"
            />
            {roots.length} {roots.length === 1 ? 'raíz' : 'raíces'}
          </span>
        )}
        {habit.kind !== 'positive' && negativeTotal > 0 && (
          <span className="flex items-center gap-1.5 text-[var(--ink-faint)]">
            −{negativeTotal} {negativeTotal === 1 ? 'tropiezo' : 'tropiezos'}
          </span>
        )}
      </figcaption>}
    </figure>
  );
}
