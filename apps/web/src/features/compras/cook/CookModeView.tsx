import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, List, Pause, Play, Timer } from 'lucide-react';
import {
  cookProgressKey,
  formatTimerMs,
  remainingTimerMs,
  scaleIngredientLabel,
  type CookTimer,
  type ShoppingGroup,
} from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { useBackHandler } from '../../../lib/navigation-history';
import { useImmersiveMode } from '../../../lib/immersive-mode';
import { SPRING_GENTLE } from '../../../lib/motion';
import { Button } from '../Controls';
import type { Vault } from '../types';
import { CookAskSheet } from './CookAskSheet';
import { CookDone } from './CookDone';
import { CookMise } from './CookMise';
import { CookStep } from './CookStep';
import { useCookTimers } from './useCookTimers';
import { useWakeLock } from './useWakeLock';
import './cook.css';

import { savedScale, scaledRecipe } from './cookScale';

type CookStage = 'mise' | 'done' | number;

function loadProgress(groupId: string): { stage: CookStage; timers: CookTimer[] } {
  try {
    const raw = localStorage.getItem(cookProgressKey(groupId));
    if (!raw) return { stage: 'mise', timers: [] };
    const parsed = JSON.parse(raw) as { stage?: CookStage; timers?: CookTimer[] };
    return {
      stage: parsed.stage === 'mise' || parsed.stage === 'done' || typeof parsed.stage === 'number' ? parsed.stage : 'mise',
      timers: Array.isArray(parsed.timers) ? parsed.timers : [],
    };
  } catch {
    return { stage: 'mise', timers: [] };
  }
}

export function CookModeView({
  group: original,
  scale = savedScale(original.id),
  vault,
  onSaveNote,
  onExit,
}: {
  group: ShoppingGroup;
  scale?: number;
  vault?: Vault;
  onSaveNote: (note: string) => Promise<void> | void;
  onExit: () => void;
}) {
  const group = scaledRecipe(original, scale);
  const steps = group.steps ?? [];
  const saved = loadProgress(group.id);
  const [stage, setStage] = useState<CookStage>(
    typeof saved.stage === 'number' && saved.stage >= 0 && saved.stage < steps.length ? saved.stage : 'mise',
  );
  const [direction, setDirection] = useState(1);
  const [showIngredients, setShowIngredients] = useState(false);
  const [showAsk, setShowAsk] = useState(false);
  const timerState = useCookTimers(saved.timers);

  useWakeLock(true);
  useImmersiveMode(true, 'cook-mode');
  useBackHandler(true, () => {
    if (showAsk) setShowAsk(false);
    else if (showIngredients) setShowIngredients(false);
    else onExit();
  });

  useEffect(() => {
    if (stage === 'done') {
      try {
        localStorage.removeItem(cookProgressKey(group.id));
      } catch {
        // ignore
      }
      return;
    }
    try {
      localStorage.setItem(cookProgressKey(group.id), JSON.stringify({ stage, scale, timers: timerState.timers }));
    } catch {
      // ignore
    }
  }, [group.id, stage, scale, timerState.timers]);

  const progress =
    stage === 'mise' ? 0 : stage === 'done' ? 1 : steps.length ? (stage + 1) / steps.length : 1;
  const activeStep = typeof stage === 'number' ? steps[stage] : undefined;
  const soonest = timerState.soonest;
  const soonestLabel = soonest ? formatTimerMs(remainingTimerMs(soonest, timerState.now)) : '';

  return (
    <div className="cook-overlay" role="dialog" aria-modal="true" aria-label={`Modo cocina: ${group.name}`}>
      <header className="cook-topbar">
        <Button className="cook-back" onClick={onExit}>
          <ArrowLeft size={18} />
          Salir
        </Button>

        <div className="cook-progress-wrap">
          <span className="cook-progress-label">
            {stage === 'mise'
              ? 'Preparación'
              : stage === 'done'
                ? 'Listo'
                : `Paso ${stage + 1} de ${steps.length}`}
          </span>
          <div className="cook-progress-track" aria-hidden>
            <motion.div
              className="cook-progress-fill"
              animate={{ scaleX: progress }}
              transition={SPRING_GENTLE}
            />
          </div>
        </div>

        <div className="cook-top-actions">
          {soonest && (
            <button
              type="button"
              className="cook-timer-pill"
              onClick={() => timerState.toggle(soonest.id)}
              title="Pausar o reanudar temporizador"
            >
              <Timer size={13} />
              <RollingNumber value={soonestLabel} ariaLabel={soonestLabel} />
              {soonest.pausedRemainingMs != null ? <Play size={11} /> : <Pause size={11} />}
            </button>
          )}
          <Button className="cook-ingredients-btn" onClick={() => setShowIngredients(true)}>
            <List size={16} />
            <span>Ingredientes</span>
          </Button>
        </div>
      </header>

      <main className="cook-main">
        <AnimatePresence mode="popLayout" initial={false}>
          {stage === 'mise' && (
            <motion.div
              key="mise"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <CookMise
                items={group.items}
                onStart={() => {
                  setDirection(1);
                  setStage(steps.length > 0 ? 0 : 'done');
                }}
                onSkip={() => {
                  setDirection(1);
                  setStage(steps.length > 0 ? 0 : 'done');
                }}
              />
            </motion.div>
          )}

          {activeStep && (
            <CookStep
              step={activeStep}
              index={stage as number}
              total={steps.length}
              direction={direction}
              groupItems={group.items}
              onPrev={() => {
                setDirection(-1);
                setStage(Math.max(0, (stage as number) - 1));
              }}
              onNext={() => {
                setDirection(1);
                if ((stage as number) + 1 >= steps.length) setStage('done');
                else setStage((stage as number) + 1);
              }}
              onStartTimer={timerState.startTimer}
              onAsk={() => setShowAsk(true)}
            />
          )}

          {stage === 'done' && (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
            >
              <CookDone
                recipeName={group.name}
                onSaveAndExit={async (note) => {
                  if (note) await onSaveNote(note);
                  onExit();
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {showIngredients && (
          <BottomSheet title="Ingredientes" close={() => setShowIngredients(false)}>
            <ul className="cook-sheet-ingredients">
              {group.items.map((item, i) => (
                <li key={`${i}-${item.name}`}>
                  {scaleIngredientLabel(item.quantity, item.unit, item.name)}
                </li>
              ))}
            </ul>
          </BottomSheet>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAsk && activeStep && (
          <CookAskSheet
            vault={vault}
            group={group}
            step={activeStep}
            close={() => setShowAsk(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
