import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, RefreshCw } from 'lucide-react';
import { normalizeHabitAnchors } from '@laifos/core';
import { Sheet } from '../../components/ui/Sheet';
import { Button, Chip, IconButton } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import type { Habit } from './types';
import type { HabitRootAiContext } from './rootIdeas';
import { HabitAnchorsFields } from './HabitAnchorsFields';
import { START_DURATIONS, pickDefaultStartStep, type StartDuration } from './startBridge';
import { StartBridgeUnblock } from './StartBridgeUnblock';
import { StartBridgeTimer } from './StartBridgeTimer';

type Phase = 'reconnect' | 'unblock' | 'timer';

interface Props {
  open: boolean;
  habit: Habit;
  ai?: HabitRootAiContext;
  onClose: () => void;
  onUpdateAnchors: (anchors: { whyWant?: string[]; whyAvoid?: string[] }) => void;
  onRecordLeaf: (leaf: 'pos' | 'minimal') => void;
  onSaveFrictionRoot: (text: string) => void;
}

export function StartBridgeSheet({
  open,
  habit,
  ai,
  onClose,
  onUpdateAnchors,
  onRecordLeaf,
  onSaveFrictionRoot,
}: Props) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('reconnect');
  const [duration, setDuration] = useState<StartDuration>(3);
  const [activeStep, setActiveStep] = useState('');
  const [wantIndex, setWantIndex] = useState(0);
  const [avoidIndex, setAvoidIndex] = useState(0);
  const [editingAnchors, setEditingAnchors] = useState(false);
  const [draftWant, setDraftWant] = useState<string[]>(habit.whyWant?.length ? habit.whyWant : ['']);
  const [draftAvoid, setDraftAvoid] = useState<string[]>(habit.whyAvoid?.length ? habit.whyAvoid : ['']);

  useEffect(() => {
    if (!open) return;
    setPhase('reconnect');
    setDuration(3);
    setActiveStep('');
    setWantIndex(0);
    setAvoidIndex(0);
    setEditingAnchors(false);
    setDraftWant(habit.whyWant?.length ? habit.whyWant : ['']);
    setDraftAvoid(habit.whyAvoid?.length ? habit.whyAvoid : ['']);
  }, [open, habit.id, habit.whyWant, habit.whyAvoid]);

  const defaultStep = pickDefaultStartStep(habit);
  const workingStrategies = (habit.roots ?? []).filter(
    (root) => root.status === 'working' && root.text.trim().length > 0,
  );
  const wants = habit.whyWant ?? [];
  const avoids = habit.whyAvoid ?? [];
  const hasAnchors = wants.length > 0 || avoids.length > 0;
  const activeWant = wants.length > 0 ? wants[wantIndex % wants.length] : undefined;
  const activeAvoid = avoids.length > 0 ? avoids[avoidIndex % avoids.length] : undefined;

  function saveAnchors() {
    onUpdateAnchors({
      whyWant: normalizeHabitAnchors(draftWant),
      whyAvoid: normalizeHabitAnchors(draftAvoid),
    });
    setEditingAnchors(false);
  }

  function startTimer(step: string, mins: StartDuration) {
    setActiveStep(step);
    setDuration(mins);
    setPhase('timer');
  }

  function handleTimerFinish(outcome: 'full' | 'minimal' | 'root') {
    if (outcome === 'full') onRecordLeaf('pos');
    else if (outcome === 'minimal') onRecordLeaf('minimal');
    else onSaveFrictionRoot(activeStep ? `Hoy no pude con: ${activeStep}` : 'Hoy no pude empezar');
    onClose();
  }

  return (
    <Sheet heading={phase === 'timer' ? 'En marcha' : phase === 'unblock' ? 'Destrabe rápido' : 'Puente de arranque'} closeLabel="Cerrar puente de arranque" open={open} onClose={onClose} label="Puente de arranque" size="md">
      <div className="space-y-5 text-sm">
        <p className="truncate text-xs text-[var(--ink-soft)]">{habit.label}</p>
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'reconnect' && (
            <motion.div
              key="bridge-reconnect"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
              className="space-y-5"
            >
              {editingAnchors ? (
                <div className="space-y-3 border-b border-[var(--line)] pb-4">
                  <HabitAnchorsFields
                    whyWant={draftWant}
                    whyAvoid={draftAvoid}
                    onChangeWant={setDraftWant}
                    onChangeAvoid={setDraftAvoid}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onClick={() => setEditingAnchors(false)}
                      className="min-h-9 rounded-full px-3 text-xs text-[var(--ink-soft)]"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      onClick={saveAnchors}
                      className="min-h-9 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                    >
                      Guardar
                    </Button>
                  </div>
                </div>
              ) : hasAnchors ? (
                <div className="divide-y divide-[var(--line)] border-b border-[var(--line)] pb-1">
                  {activeWant && (
                    <div className="flex items-start justify-between gap-2 pb-3">
                      <p className="min-w-0 text-sm leading-relaxed text-[var(--ink)]">
                        <span className="font-medium text-[var(--ink-soft)]">Lo que quieres: </span>
                        {activeWant}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        {wants.length > 1 && (
                          <IconButton
                            type="button"
                            aria-label="Ver otra razón de lo que quieres"
                            onClick={() => setWantIndex((i) => i + 1)}
                            className="grid size-8 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
                          >
                            <RefreshCw size={13} aria-hidden="true" />
                          </IconButton>
                        )}
                      </div>
                    </div>
                  )}
                  {activeAvoid && (
                    <div className="flex items-start justify-between gap-2 py-3">
                      <p className="min-w-0 text-sm leading-relaxed text-[var(--ink-soft)]">
                        <span className="font-medium">Lo que no quieres repetir: </span>
                        {activeAvoid}
                      </p>
                      {avoids.length > 1 && (
                        <IconButton
                          type="button"
                          aria-label="Ver otra razón de lo que no quieres repetir"
                          onClick={() => setAvoidIndex((i) => i + 1)}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                        </IconButton>
                      )}
                    </div>
                  )}
                  <div className="flex justify-end py-1">
                    <button
                      type="button"
                      onClick={() => setEditingAnchors(true)}
                      className="min-h-8 cursor-pointer text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
                    >
                      Editar razones
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border-b border-[var(--line)] pb-3">
                  <button
                    type="button"
                    onClick={() => setEditingAnchors(true)}
                    className="min-h-9 cursor-pointer text-left text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                  >
                    Anota en 10 segundos por qué haces esto
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <p className="text-xs font-medium text-[var(--ink-soft)]">Tu paso mínimo ahora</p>
                <p className="text-base font-semibold leading-snug text-[var(--ink)]">{defaultStep.text}</p>

                <div className="flex items-center gap-2" role="group" aria-label="Duración de arranque">
                  {START_DURATIONS.map((mins) => (
                    <Chip
                      key={mins}
                      type="button"
                      variant="choice"
                      aria-pressed={duration === mins}
                      onClick={() => setDuration(mins)}
                    >
                      {mins} min
                    </Chip>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="primary"
                  onClick={() => startTimer(defaultStep.text, duration)}
                  className="flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)]"
                >
                  Empezar ahora ({duration} min)
                </Button>
              </div>

              {workingStrategies.length > 0 && (
                <div className="space-y-2 border-t border-[var(--line)] pt-4">
                  <p className="text-xs font-medium text-[var(--ink-soft)]">
                    Lo que ya te ha funcionado
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {workingStrategies.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => startTimer(item.text.trim(), duration)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-inset)] px-3.5 text-left text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)]"
                      >
                        <Check size={12} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
                        <span>{item.text.trim()}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setPhase('unblock')}
                  className="min-h-10 cursor-pointer text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                >
                  Sigo trabado, necesito una idea ahora
                </button>
              </div>
            </motion.div>
          )}

          {phase === 'unblock' && (
            <motion.div
              key="bridge-unblock"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
            >
              <StartBridgeUnblock
                habit={habit}
                ai={ai}
                onStartStep={startTimer}
                onSaveAsRoot={onSaveFrictionRoot}
                onBack={() => setPhase('reconnect')}
              />
            </motion.div>
          )}

          {phase === 'timer' && (
            <motion.div
              key="bridge-timer"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
            >
              <StartBridgeTimer
                stepText={activeStep || defaultStep.text}
                durationMinutes={duration}
                onFinish={handleTimerFinish}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Sheet>
  );
}
