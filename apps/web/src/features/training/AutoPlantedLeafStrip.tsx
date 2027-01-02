import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { civil } from '../schedule/calendar';
import type { AutoPlantedLeafInfo } from './types';

export function AutoPlantedLeafStrip({
  info,
  onAdjust,
}: {
  info: AutoPlantedLeafInfo;
  onAdjust?: (habitId: string, date: string, action: 'minimal' | 'full' | 'undo') => void;
}) {
  const reduced = useReducedMotion();
  const [leafKind, setLeafKind] = useState<'full' | 'minimal'>(info.leafKind);
  const [undone, setUndone] = useState(false);

  const isToday = info.date === civil();
  const quotaSuffix = info.quotaLabel ? ` (${info.quotaLabel})` : '';
  const altKind = leafKind === 'full' ? 'minimal' : 'full';

  const handleAdjust = (action: 'minimal' | 'full' | 'undo') => {
    if (!onAdjust) return;
    triggerHaptic('selection');
    onAdjust(info.habitId, info.date, action);
    if (action === 'undo') {
      setUndone(true);
    } else {
      setLeafKind(action);
      setUndone(false);
    }
  };

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, scale: 0.96, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-y border-[var(--line)] py-3 text-xs"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 text-[var(--ink)]">
        <Leaf size={14} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span className="leading-snug">
          {undone
            ? `Hoja quitada de ${info.habitLabel}`
            : info.alreadyHadLeaf
              ? `Tu hoja de ${isToday ? 'hoy' : 'ese día'} en ${info.habitLabel} ya estaba registrada${quotaSuffix}`
              : `Hoja ${leafKind === 'full' ? 'completa' : 'mínima'} plantada en ${info.habitLabel}${quotaSuffix}`}
        </span>
      </div>

      {onAdjust && (
        <div className="flex shrink-0 items-center gap-2.5">
          {undone ? (
            <button
              type="button"
              onClick={() => handleAdjust(leafKind)}
              className="!min-h-8 !min-w-0 cursor-pointer font-medium text-[var(--accent)] hover:underline"
            >
              Volver a sumar
            </button>
          ) : (
            <>
              {!info.alreadyHadLeaf && (
                <button
                  type="button"
                  onClick={() => handleAdjust(altKind)}
                  className="!min-h-8 !min-w-0 cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline"
                >
                  {altKind === 'minimal' ? 'Cambiar a mínima' : 'Cambiar a completa'}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAdjust('undo')}
                className="!min-h-8 !min-w-0 cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline"
              >
                Deshacer
              </button>
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}
