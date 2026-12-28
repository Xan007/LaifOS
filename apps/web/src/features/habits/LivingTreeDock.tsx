import { createPortal } from 'react-dom';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import { Leaf, X } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { LEAF_PATHS } from './treeGeometry';
import type { useLeafPlanting } from './useLeafPlanting';

interface DockProps {
  plantingApi: ReturnType<typeof useLeafPlanting>;
  leafColor: string;
  reduce: boolean;
  onCancel?: () => void;
}

export function LivingTreePlantingDock({ plantingApi, leafColor, reduce, onCancel }: DockProps) {
  return (
    <>
      <AnimatePresence>
        {plantingApi.planting && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96, transition: timing.leave }}
            transition={timing.quick}
            className="mt-2 flex flex-col items-center gap-2 border-y border-[var(--line)] py-3"
          >
            <div className="flex items-center gap-3">
              <div
                {...plantingApi.handleProps}
                role="button"
                tabIndex={0}
                aria-label="Arrastra esta hoja hacia una rama"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    plantingApi.plantQuick();
                  }
                }}
                className="tree-dock-handle grid size-12 cursor-grab place-items-center rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] active:cursor-grabbing"
              >
                <Leaf
                  size={22}
                  className={plantingApi.isDragging ? 'opacity-25' : 'tree-dock-leaf'}
                  color={leafColor}
                  fill={leafColor}
                />
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-[var(--ink)]">
                  Toca una rama para colocarla o pulsa Plantar rápido
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={plantingApi.plantQuick}
                    className="inline-flex min-h-8 items-center rounded-full bg-[var(--bg-inset)] px-3 text-[11px] font-medium text-[var(--ink)]"
                  >
                    Plantar rápido
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      plantingApi.cancelPlanting();
                      onCancel?.();
                    }}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-[11px] text-[var(--ink-soft)]"
                  >
                    <X size={12} /> Cancelar
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1:1 viewport-pixel floating leaf layer (zero SVG viewBox drift) */}
      {typeof document !== 'undefined' &&
        plantingApi.isDragging &&
        plantingApi.planting &&
        createPortal(
          <motion.div
            aria-hidden="true"
            style={{
              x: plantingApi.dragX,
              y: plantingApi.dragY,
              rotate: plantingApi.dragRotate,
            }}
            className="pointer-events-none fixed left-0 top-0 z-[80] -ml-5 -mt-6"
          >
            <svg width="40" height="44" viewBox="-18 -30 36 36" className="overflow-visible">
              <path d={LEAF_PATHS[0]} fill={leafColor} />
              <path d="M0 1 Q-2 -7 1 -20" fill="none" stroke="var(--bg-canvas)" strokeWidth={1.3} opacity={0.62} />
            </svg>
          </motion.div>,
          document.body,
        )}
    </>
  );
}

interface CaptionProps {
  fullCount: number;
  minimalCount: number;
  fullColor: string;
  minimalColor: string;
  showRoots: boolean;
  rootsCount: number;
  showNegatives: boolean;
  negativeTotal: number;
}

export function LivingTreeCaption({
  fullCount,
  minimalCount,
  fullColor,
  minimalColor,
  showRoots,
  rootsCount,
  showNegatives,
  negativeTotal,
}: CaptionProps) {
  return (
    <figcaption className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-[var(--ink-soft)]">
      <span className="inline-flex items-center gap-1.5">
        <Leaf size={14} color={fullColor} fill={fullColor} />
        <NumberFlow
          value={fullCount}
          aria-label={`${fullCount} completas`}
          className="font-medium text-[var(--ink)] tabular-nums"
        />
        <span>completa{fullCount === 1 ? '' : 's'}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Leaf size={14} color={minimalColor} fill={minimalColor} />
        <NumberFlow
          value={minimalCount}
          aria-label={`${minimalCount} mínimas`}
          className="font-medium text-[var(--ink)] tabular-nums"
        />
        <span>mínima{minimalCount === 1 ? '' : 's'}</span>
      </span>
      {showRoots && rootsCount > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2 rounded-full"
            style={{ background: 'color-mix(in oklab, var(--ink) 45%, oklch(52% .08 58))' }}
            aria-hidden="true"
          />
          <NumberFlow value={rootsCount} className="font-medium text-[var(--ink)] tabular-nums" />
          <span>{rootsCount === 1 ? 'raíz' : 'raíces'}</span>
        </span>
      )}
      {showNegatives && negativeTotal > 0 && (
        <span className="inline-flex items-center gap-1.5 text-[var(--ink-faint)]">
          −{negativeTotal} {negativeTotal === 1 ? 'tropiezo' : 'tropiezos'}
        </span>
      )}
    </figcaption>
  );
}
