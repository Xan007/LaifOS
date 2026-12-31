import { useId } from 'react';
import { motion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import type { TreeVitality } from './leaves';
import {
  LEAF_PATHS,

  type DrawnRoot,
  type TreeSlot,
  type TreeStageInfo,
} from './treeGeometry';
import type { FlyingLeafState } from './useLeafPlanting';

export function TreeAtmosphere({
  stage,
  auraColor,
  vitality,
}: {
  stage: TreeStageInfo;
  auraColor: string;
  vitality: TreeVitality;
}) {
  const gradId = `laifos-aura-${useId().replace(/:/g, '')}`;
  const auraOpacity =
    vitality === 'vibrant'
      ? 'var(--tree-aura-op, 0.15)'
      : vitality === 'autumn'
        ? 'calc(var(--tree-aura-op, 0.15) * 0.45)'
        : '0';
  const radius = Math.round(stage.haloRadius * 0.92);

  return (
    <g aria-hidden="true">
      {vitality !== 'dormant' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={auraColor} stopOpacity="1" />
              <stop offset="58%" stopColor={auraColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={auraColor} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx={180}
            cy={138}
            r={radius}
            fill={`url(#${gradId})`}
            className="tree-aura"
            style={{ opacity: auraOpacity }}
          />
        </>
      )}
      <ellipse
        cx={180}
        cy={246}
        rx={Math.round(stage.haloRadius * 0.62)}
        ry={5}
        fill="var(--ink-faint)"
        opacity={0.08}
      />
    </g>
  );
}

export function TreeRootsLayer({
  sprout,
  drawnRoots,
  selectedRootId,
  onSelectRoot,
  workingColor,
  rootPulseKey,
  reduce,
}: {
  sprout?: boolean;
  drawnRoots: readonly DrawnRoot[];
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  workingColor: string;
  rootPulseKey?: number;
  reduce: boolean;
}) {
  const gradient = useId();
  const defaultRootFill = 'oklch(var(--tree-bark-l) .087 54)';

  return (
    <g aria-label="Raíces subterráneas" transform={sprout ? 'translate(180 244) scale(.69 .8) translate(-180 -244)' : undefined}>
      <defs>
        <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="244" y2="317">
          <stop stopColor={defaultRootFill}/>
          <stop offset=".62" stopColor="oklch(57% .07 57)" stopOpacity=".75"/>
          <stop offset="1" stopColor="oklch(56% .06 57)" stopOpacity="0"/>
        </linearGradient>
        <linearGradient id={gradient + '-working'} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="244" y2="317">
          <stop stopColor={workingColor}/>
          <stop offset=".58" stopColor={workingColor} stopOpacity=".72"/>
          <stop offset="1" stopColor={workingColor} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <g>
        {drawnRoots.map(({ root, d, centerline, opacity }, index) => {
          const isSelected = selectedRootId === root.id;
          const isWorking = root.status === 'working';
          const isCrossed = root.status === 'crossed';
          const fill = isSelected
            ? workingColor
            : isWorking
              ? 'url(#' + gradient + '-working)'
              : 'url(#' + gradient + ')';
          const baseOpacity = isSelected ? 1 : isWorking ? 0.96 : isCrossed ? opacity * 0.42 : opacity;

          return (
            <g
              key={root.id}
              onClick={onSelectRoot ? () => onSelectRoot(root.id) : undefined}
              role={onSelectRoot ? 'button' : undefined}
              tabIndex={onSelectRoot ? 0 : undefined}
              aria-label={onSelectRoot ? `Raíz${isWorking ? ' que funciona' : ''}: ${root.text}` : undefined}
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
              <title>{isWorking ? `Te funciona: ${root.text}` : root.text}</title>
              <path className="tree-radicle" d={d} fill={fill} opacity={baseOpacity}/>
              {isWorking && (
                <path
                  d={centerline}
                  stroke={workingColor}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  opacity="0.65"
                  fill="none"
                />
              )}
              <path d={centerline} stroke="transparent" strokeWidth="7" fill="none"/>
              {!!rootPulseKey && !reduce && index === drawnRoots.length - 1 &&
                <motion.path key={rootPulseKey} d={centerline} stroke="oklch(75% .13 68)" fill="none"
                  strokeWidth="2" initial={{pathLength: 0}} animate={{pathLength: 1, opacity: [0,1,0]}}
                  transition={{duration: .85}}/>}
            </g>
          );
        })}
      </g>
    </g>
  );
}

export function TreePlantingOverlay({
  availableBuds,
  magnetBudId,
  budColor,
  flying,
  flyingColor,
  leafPath = LEAF_PATHS[0],
  onSelectBud,
}: {
  availableBuds: readonly TreeSlot[];
  magnetBudId: string | null;
  budColor: string;
  flying: FlyingLeafState | null;
  flyingColor: string;
  leafPath?: string;
  onSelectBud: (slot: TreeSlot, pointer?: { x: number; y: number }) => void;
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
              onClick={event => onSelectBud(bud, event.detail ? { x: event.clientX, y: event.clientY } : undefined)}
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
          <path d={leafPath} fill={flyingColor} />
        </motion.g>
      )}
    </>
  );
}
