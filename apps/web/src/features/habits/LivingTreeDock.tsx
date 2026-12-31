import { TREE_STAGES, FIRST_FRUIT_LEAVES, FRUIT_INTERVAL_LEAVES, REBIRTH_LEAF_THRESHOLD } from '@laifos/core';
import { LeafGlyph } from './LeafGlyph';
import type { Species } from './species';
import { createPortal } from 'react-dom';
import { Popover } from '@base-ui/react/popover';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import { Info, X } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { LEAF_PATHS, type TreeStageId } from './treeGeometry';
import type { useLeafPlanting } from './useLeafPlanting';

interface DockProps {
  plantingApi: ReturnType<typeof useLeafPlanting>;
  leafColor: string;
  leafPath?: string;
  reduce: boolean;
  onCancel?: () => void;
}

export function LivingTreePlantingDock({
  plantingApi,
  leafColor,
  leafPath = LEAF_PATHS[0],
  reduce,
  onCancel,
}: DockProps) {
  return (
    <>
      <AnimatePresence>
        {plantingApi.planting && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96, transition: timing.leave }}
            transition={timing.quick}
            className="mt-2 flex flex-col items-center gap-2 py-3"
          >
            <div className="flex items-center gap-3">
              <div
                {...plantingApi.handleProps}
                aria-hidden="true"
                className="tree-dock-handle grid size-12 cursor-grab place-items-center rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] active:cursor-grabbing"
              >
                <svg width="26" height="26" viewBox="-17 -32 34 36" aria-hidden="true"
                  className={plantingApi.isDragging ? 'opacity-25' : 'tree-dock-leaf'}>
                  <path d={leafPath} fill={leafColor} />
                </svg>
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-[var(--ink)]">
                  Toca un brote o arrastra la hoja
                </p>
                <div>
                  <Button
                    type="button"
                    onClick={() => {
                      plantingApi.cancelPlanting();
                      onCancel?.();
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-xs text-[var(--ink-soft)]"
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
              <path d={leafPath} fill={leafColor} />
              <path d="M0 1 Q-1.2 -7 0.6 -18" fill="none" stroke="var(--bg-canvas)" strokeWidth={1.1} opacity={0.35} />
            </svg>
          </motion.div>,
          document.body,
        )}
    </>
  );
}

interface CaptionProps {
  kind: Species;
  fullCount: number;
  minimalCount: number;
  fullColor: string;
  minimalColor: string;
  fruitsCount?: number;
  fruitColor?: string;
  showRoots: boolean;
  rootsCount: number;
  showNegatives: boolean;
  negativeTotal: number;
}

export function LivingTreeCaption({
  kind,
  fullCount,
  minimalCount,
  fullColor,
  minimalColor,
  fruitsCount = 0,
  fruitColor,
  showRoots,
  rootsCount,
  showNegatives,
  negativeTotal,
}: CaptionProps) {
  return (
    <figcaption className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-[var(--ink-soft)]">
      <span className="inline-flex items-center gap-1.5">
        <LeafGlyph kind={kind} color={fullColor} />
        <NumberFlow
          value={fullCount}
          aria-label={`${fullCount} completas`}
          className="font-medium text-[var(--ink)] tabular-nums"
        />
        <span>completa{fullCount === 1 ? '' : 's'}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <LeafGlyph kind={kind} color={minimalColor} minimal />
        <NumberFlow
          value={minimalCount}
          aria-label={`${minimalCount} mínimas`}
          className="font-medium text-[var(--ink)] tabular-nums"
        />
        <span>mínima{minimalCount === 1 ? '' : 's'}</span>
      </span>
      {fruitsCount > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-full"
            style={{ background: fruitColor ?? 'oklch(var(--tree-fruit-l, 0.62) var(--tree-fruit-c, 0.12) 38)' }}
            aria-hidden="true"
          />
          <NumberFlow value={fruitsCount} className="font-medium text-[var(--ink)] tabular-nums" />
          <span>{fruitsCount === 1 ? 'fruto' : 'frutos'}</span>
        </span>
      )}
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


export function TreePhaseInfo({ stageId }: { stageId: TreeStageId }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Cómo crece tu árbol"
        className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
      >
        <Info size={13} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={8} className="z-[90]">
          <Popover.Popup
            aria-label="Cómo crece tu árbol"
            className="w-72 rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4 text-xs text-[var(--ink-soft)] outline-none"
          >
            <p className="mb-2.5 font-medium text-[var(--ink)]">Fases del árbol</p>
            <ul className="space-y-1.5">
              {TREE_STAGES.map((item, i) => {
                const next = TREE_STAGES[i + 1];
                const current = item.id === stageId;
                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-3 ${
                      current ? 'font-medium text-[var(--ink)]' : ''
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="tabular-nums text-[var(--ink-faint)]">{item.start}{next ? ' a ' + (next.start - 1) : '+'} hojas</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 leading-relaxed">
              Cada día suma una hoja en un ciclo de {REBIRTH_LEAF_THRESHOLD} días. El primer fruto aparece a las {FIRST_FRUIT_LEAVES} y luego cada {FRUIT_INTERVAL_LEAVES} hojas. Al llegar a {REBIRTH_LEAF_THRESHOLD} puedes sembrar otro árbol sin perder tus raíces.
            </p>
            <p className="mt-2 leading-relaxed">
              Si pasan varios días sin regarlo, el árbol se va secando poco a poco. Basta una sola hoja (incluso mínima) para devolverle el color.
            </p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
