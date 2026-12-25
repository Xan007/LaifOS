import { motion } from 'motion/react';
import { SPRING_GENTLE, SPRING_TACTILE } from '../../lib/motion';
import {
  LEAF_PATHS,
  ROOT_BOUNDS,
  type DrawnRoot,
  type TreeSlot,
  type TreeStageInfo,
} from './treeGeometry';
import type { FlyingLeafState, PlantingBurst } from './useLeafPlanting';

const MOTES = [
  { cx: 112, cy: 84, r: 2.1, mx: '7px', my: '-11px', dur: '7.2s', delay: '0s' },
  { cx: 248, cy: 76, r: 1.8, mx: '-6px', my: '-9px', dur: '8.1s', delay: '1.1s' },
  { cx: 184, cy: 52, r: 2.3, mx: '5px', my: '-12px', dur: '6.8s', delay: '2.2s' },
  { cx: 88, cy: 146, r: 1.7, mx: '8px', my: '-8px', dur: '7.6s', delay: '0.6s' },
  { cx: 278, cy: 132, r: 2, mx: '-7px', my: '-10px', dur: '8.5s', delay: '1.8s' },
] as const;

const BURST_VECTORS = [
  { dx: -22, dy: -16, r: 2.4 },
  { dx: 20, dy: -18, r: 2.2 },
  { dx: -14, dy: -26, r: 1.9 },
  { dx: 12, dy: -28, r: 2.1 },
  { dx: -26, dy: 4, r: 1.8 },
  { dx: 26, dy: 2, r: 1.9 },
  { dx: 0, dy: -30, r: 2.3 },
] as const;

export function TreeAtmosphere({
  stage,
  haloColor,
  reduce,
}: {
  stage: TreeStageInfo;
  haloColor: string;
  reduce: boolean;
}) {
  return (
    <g aria-hidden="true">
      <defs>
        <radialGradient id="laifos-tree-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={haloColor} stopOpacity="0.85" />
          <stop offset="62%" stopColor={haloColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={haloColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle
        cx={180}
        cy={126}
        r={stage.haloRadius}
        fill="url(#laifos-tree-halo)"
        className="tree-halo"
        style={{ ['--halo-op' as string]: stage.haloOpacity }}
      />
      {!reduce &&
        MOTES.slice(0, stage.moteCount).map((mote, idx) => (
          <circle
            key={idx}
            cx={mote.cx}
            cy={mote.cy}
            r={mote.r}
            fill={haloColor}
            className="tree-mote"
            style={{
              ['--mx' as string]: mote.mx,
              ['--my' as string]: mote.my,
              ['--mote-dur' as string]: mote.dur,
              ['--mote-delay' as string]: mote.delay,
            }}
          />
        ))}
    </g>
  );
}

export function TreeRootsLayer({
  drawnRoots,
  selectedRootId,
  onSelectRoot,
  workingColor,
  rootPulseKey,
  reduce,
}: {
  drawnRoots: readonly DrawnRoot[];
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  workingColor: string;
  rootPulseKey?: number;
  reduce: boolean;
}) {
  const defaultRootFill = 'color-mix(in oklab, var(--ink) 44%, oklch(52% .08 58))';

  return (
    <g aria-label="Raíces subterráneas">
      <defs>
        <clipPath id="laifos-roots-clip">
          <rect
            x={16}
            y={ROOT_BOUNDS.soilY - 3}
            width={328}
            height={ROOT_BOUNDS.clipBottomY - ROOT_BOUNDS.soilY + 3}
          />
        </clipPath>
      </defs>
      <g clipPath="url(#laifos-roots-clip)">
        {drawnRoots.map(({ root, tier, d, centerline, tipX, tipY, opacity }) => {
          const isSelected = selectedRootId === root.id;
          const isWorking = root.status === 'working';
          const isCrossed = root.status === 'crossed';
          const fill = isWorking ? workingColor : defaultRootFill;
          const baseOpacity = isSelected ? 1 : isCrossed ? opacity * 0.42 : opacity;

          return (
            <g
              key={root.id}
              onClick={onSelectRoot ? () => onSelectRoot(root.id) : undefined}
              role={onSelectRoot ? 'button' : undefined}
              tabIndex={onSelectRoot ? 0 : undefined}
              aria-label={onSelectRoot ? `Raíz: ${root.text}` : undefined}
              onKeyDown={
                onSelectRoot
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectRoot(root.id);
                      }
                    }
                  : undefined
              }
              className={onSelectRoot ? 'cursor-pointer focus:outline-none' : undefined}
            >
              <title>{root.text}</title>
              {tier !== 'node' && d && (
                <motion.path
                  d={d}
                  fill={fill}
                  stroke={isSelected ? 'var(--ink)' : 'none'}
                  strokeWidth={isSelected ? 1.1 : 0}
                  initial={reduce ? false : { opacity: 0, scaleY: 0.65 }}
                  animate={{ opacity: baseOpacity, scaleY: 1 }}
                  transition={reduce ? { duration: 0 } : SPRING_GENTLE}
                  style={{ transformOrigin: `180px ${ROOT_BOUNDS.soilY}px` }}
                />
              )}
              {tier !== 'node' && isCrossed && centerline && (
                <path
                  d={centerline}
                  fill="none"
                  stroke="var(--bg-canvas)"
                  strokeWidth={0.85}
                  strokeDasharray="2.5 5"
                  opacity={0.42}
                />
              )}
              {isWorking && (
                <circle
                  cx={tipX}
                  cy={tipY}
                  r={tier === 'node' ? 4.5 : 5.8}
                  fill={workingColor}
                  opacity={0.22}
                />
              )}
              <circle
                cx={tipX}
                cy={tipY}
                r={isSelected ? 3.8 : isWorking ? 2.8 : tier === 'primary' ? 1.9 : 1.5}
                fill={fill}
                opacity={baseOpacity}
              />
            </g>
          );
        })}
      </g>
      {rootPulseKey && !reduce ? (
        <motion.path
          key={rootPulseKey}
          d="M180 264 C178 220 176 176 179 132 Q181 96 178 62"
          fill="none"
          stroke={workingColor}
          strokeWidth={3.2}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0.9 }}
          animate={{ pathLength: 1, opacity: [0.9, 0.75, 0] }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
    </g>
  );
}

export function TreeParticleBurst({ burst }: { burst: PlantingBurst }) {
  return (
    <g key={burst.key} aria-hidden="true">
      {BURST_VECTORS.map((v, idx) => (
        <motion.circle
          key={idx}
          cx={burst.x}
          cy={burst.y}
          r={v.r}
          fill={burst.color}
          initial={{ x: 0, y: 0, opacity: 0.92, scale: 0.9 }}
          animate={{ x: v.dx, y: v.dy, opacity: 0, scale: 0.45 }}
          transition={{ duration: 0.54, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
    </g>
  );
}

export function TreePlantingOverlay({
  availableBuds,
  magnetBudId,
  budColor,
  flying,
  flyingColor,
  onSelectBud,
}: {
  availableBuds: readonly TreeSlot[];
  magnetBudId: string | null;
  budColor: string;
  flying: FlyingLeafState | null;
  flyingColor: string;
  onSelectBud: (slot: TreeSlot) => void;
}) {
  return (
    <>
      <g aria-label="Brotes disponibles para plantar">
        {availableBuds.map((bud) => {
          const isMagnet = magnetBudId === bud.id;
          return (
            <g
              key={bud.id}
              className="tree-bud-hit"
              role="button"
              tabIndex={0}
              aria-label={`Plantar en brote ${bud.id}`}
              onClick={() => onSelectBud(bud)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectBud(bud);
                }
              }}
            >
              <circle cx={bud.x} cy={bud.y} r={18} fill="transparent" />
              <motion.g
                style={{ transformOrigin: `${bud.x}px ${bud.y}px` }}
                animate={{ scale: isMagnet ? 1.38 : 1 }}
                transition={SPRING_TACTILE}
              >
                <circle
                  cx={bud.x}
                  cy={bud.y}
                  r={isMagnet ? 12 : 9.5}
                  fill={budColor}
                  className="tree-bud-halo"
                  style={{ transformOrigin: `${bud.x}px ${bud.y}px` }}
                  opacity={isMagnet ? 0.42 : 0.25}
                />
                <circle
                  cx={bud.x}
                  cy={bud.y}
                  r={isMagnet ? 5.2 : 4}
                  fill={budColor}
                  stroke="var(--bg-canvas)"
                  strokeWidth={1.6}
                />
              </motion.g>
            </g>
          );
        })}
      </g>
      {flying && (
        <motion.g
          key={flying.key}
          aria-hidden="true"
          initial={{ x: flying.fromX, y: flying.fromY, scale: 1.12, rotate: -12 }}
          animate={{
            x: flying.target.x,
            y: flying.target.y,
            scale: flying.target.scale,
            rotate: flying.target.angle,
          }}
          transition={SPRING_TACTILE}
        >
          <path d={LEAF_PATHS[0]} fill={flyingColor} />
        </motion.g>
      )}
    </>
  );
}
