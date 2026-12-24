import { useMemo } from 'react';
import { beats, SPRING_GENTLE, timing } from '../../lib/motion';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Leaf } from 'lucide-react';
import type { Habit } from './types';
import { color, leaves } from './leaves';
import { bud, buildRootGeometry } from './canopyGeometry';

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
  const foliage = useMemo(
    () => leaves(habit).map((leaf) => ({ ...leaf, ...bud(leaf.date) })),
    [habit],
  );
  const roots = useMemo(() => (showRoots ? (habit.roots ?? []) : []), [showRoots, habit.roots]);
  const drawnRoots = useMemo(
    () => (showRoots ? buildRootGeometry(roots) : []),
    [showRoots, roots],
  );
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
              <title>{`${new Date(date).toLocaleDateString('es')} — ${type === 'full' ? 'Completa' : 'Mínima'}`}</title>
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
