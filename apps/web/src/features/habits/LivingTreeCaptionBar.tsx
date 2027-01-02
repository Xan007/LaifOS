import { fruitMilestoneLeaves } from '@laifos/core';
import { Sprout } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { generationOrderLabel, type VitalityInfo } from './leaves';
import { TreePhaseInfo } from './LivingTreeDock';
import type { PlacedLeaf, TreeStageInfo } from './treeGeometry';

interface Props {
  stage: TreeStageInfo;
  activeLeafCount: number;
  generationNumber: number;
  hasGenerations: boolean;
  vitality: VitalityInfo;
  preview?: PlacedLeaf;
  previewNote?: string;
  inspectedFruit: number | null;
  canRebirth: boolean;
  plantingActive: boolean;
  reduce: boolean;
  onRequestRebirth?: () => void;
}

export function LivingTreeCaptionBar({
  stage,
  activeLeafCount,
  generationNumber,
  hasGenerations,
  vitality,
  preview,
  previewNote,
  inspectedFruit,
  canRebirth,
  plantingActive,
  reduce,
  onRequestRebirth,
}: Props) {
  const showVitalityHint = vitality.state !== 'vibrant' || vitality.reawakening;
  const captionKey =
    inspectedFruit !== null ? `f-${inspectedFruit}` : preview ? preview.date : stage.label;

  return (
    <>
      <figcaption className="mt-1.5 flex flex-col items-center gap-1">
        <div className="flex items-center justify-center gap-1">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p
              key={captionKey}
              className="text-center text-xs text-[var(--ink-soft)]"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -5 }}
              transition={timing.quick}
            >
              {inspectedFruit !== null ? (
                <>Fruto {inspectedFruit + 1}, hito de {fruitMilestoneLeaves(inspectedFruit)} hojas</>
              ) : preview ? (
                <>
                  Hoja {preview.ordinal}, {preview.type === 'full' ? 'completa' : 'mínima'} del{' '}
                  {new Date(preview.date).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
                </>
              ) : (
                <>
                  {hasGenerations && `${generationOrderLabel(generationNumber)}, `}
                  {stage.label} con {activeLeafCount} {activeLeafCount === 1 ? 'hoja' : 'hojas'}
                </>
              )}
            </motion.p>
          </AnimatePresence>
          <TreePhaseInfo stageId={stage.id} />
        </div>
        {preview && previewNote && (
          <p className="max-w-full truncate text-xs text-[var(--ink)]">{previewNote}</p>
        )}
        {showVitalityHint && !preview && (
          <p className="text-center text-[11px] text-[var(--ink-soft)]">{vitality.label}</p>
        )}
      </figcaption>

      {canRebirth && onRequestRebirth && !plantingActive && (
        <div className="mt-2.5 flex justify-center">
          <Button
            type="button"
            onClick={onRequestRebirth}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-inset)] px-4 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <Sprout size={14} className="text-[var(--accent)]" />
            Sembrar siguiente árbol
          </Button>
        </div>
      )}
    </>
  );
}
