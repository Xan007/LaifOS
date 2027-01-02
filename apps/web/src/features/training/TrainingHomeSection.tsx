import { useId, useMemo, useState } from 'react';
import { ChevronDown, History, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  computeTrainingProgress,
  type CalisthenicsExercise,
  type DailyWellbeingStatus,
  type MuscleFeelStatus,
  type MuscleGroup,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { EASE_EDITORIAL } from '../../lib/motion';
import { AnatomicalBodyMap, type MuscleClickAnchor, type RoutineMuscleHighlight } from './AnatomicalBodyMap';
import { MuscleFeelPopover, type DesktopMuscleSelection } from './MuscleFeelPopover';
import { RoutineReadiness } from './RoutineReadiness';
import { TrainingRoutineHeader } from './TrainingRoutineHeader';
import { TrainingRoutineStrip } from './TrainingRoutineStrip';
import { WeeklyBalanceStrip } from './WeeklyBalanceStrip';
import type { LinkedTrainingHabitBridge, TrainingStore } from './types';

type UtilityTab = 'body' | 'week';
const UTILITY_TABS = [{ id: 'body', label: 'Cuerpo' }, { id: 'week', label: 'Mi semana' }] as const;

export interface TrainingHomeSectionProps {
  store: TrainingStore;
  selectedTemplate: WorkoutTemplate | null;
  routineMuscles: RoutineMuscleHighlight;
  focusedMuscles: RoutineMuscleHighlight | null;
  todayWellbeing: DailyWellbeingStatus;
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  warmupChecked: boolean;
  linkedHabit?: LinkedTrainingHabitBridge;
  onToggleWarmup: () => void;
  onOpenWarmup: () => void;
  onClearTodayEquipment: () => void;
  desktopSelection: DesktopMuscleSelection | null;
  onClearDesktopMuscle: () => void;
  onOpenEquipment: () => void;
  onOpenSwap: () => void;
  onSelectTemplate?: (id: string) => void;
  onHoverTemplate?: (id: string | null) => void;
  onHoverExercise?: (ex: CalisthenicsExercise | null) => void;
  onSelectExercise?: (id: string) => void;
  onOpenMobileSheet?: () => void;
  onStartWorkout: (tpl: WorkoutTemplate, adapt?: boolean) => void;
  onOpenGentleDay: () => void;
  onStartMobilityQuick: () => void;
  onClearRestDay: () => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
  onNewTemplate: () => void;
  onSelectMuscle: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
  onSaveMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onOpenHistory: () => void;
  onOpenQuickSession?: () => void;
  onOpenAiVariants?: (tpl: WorkoutTemplate) => void;
  onOpenAiCreate?: () => void;
  onOpenGuide?: () => void;
}

export function TrainingHomeSection({
  store, selectedTemplate, routineMuscles, focusedMuscles, todayWellbeing, todayEquipment,
  todayOverrides, warmupChecked, linkedHabit, onToggleWarmup, onOpenWarmup, onClearTodayEquipment,
  desktopSelection, onClearDesktopMuscle, onOpenEquipment, onOpenSwap, onSelectTemplate,
  onHoverTemplate, onHoverExercise, onSelectExercise, onOpenMobileSheet, onStartWorkout,
  onOpenGentleDay, onStartMobilityQuick, onClearRestDay, onEditTemplate, onRequestDeleteTemplate,
  onNewTemplate, onSelectMuscle, onSaveMuscleFeel, onOpenHistory, onOpenQuickSession,
  onOpenAiVariants, onOpenAiCreate, onOpenGuide,
}: TrainingHomeSectionProps) {
  const { isDesktop } = useWorkspaceShell();
  const reduced = useReducedMotion();
  const tabsLayoutId = useId();
  const { nextSession, muscleMap, settings } = store;
  const [utilityTab, setUtilityTab] = useState<UtilityTab>('body');
  const progress = useMemo(() => computeTrainingProgress(store.sessions, store.exercises), [store.sessions, store.exercises]);

  return (
    <div className="w-full space-y-4">
      {(isDesktop || !onOpenMobileSheet || !selectedTemplate) && onSelectTemplate && store.templates.length > 0 && (
        <TrainingRoutineStrip
          templates={store.templates} selectedId={selectedTemplate?.id} nextTemplateId={nextSession.template?.id}
          schedulingMode={settings.schedulingMode} onSelect={onSelectTemplate} onHover={onHoverTemplate}
        />
      )}

      {selectedTemplate ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)] lg:items-start lg:gap-10">
          <div className="min-w-0">
            <TrainingRoutineHeader
              store={store} template={selectedTemplate} isDesktop={isDesktop}
              todayWellbeing={todayWellbeing} todayEquipment={todayEquipment} todayOverrides={todayOverrides}
              warmupChecked={warmupChecked} linkedHabit={linkedHabit}
              onToggleWarmup={onToggleWarmup} onOpenWarmup={onOpenWarmup} onClearTodayEquipment={onClearTodayEquipment}
              onOpenMobileSheet={onOpenMobileSheet} onOpenEquipment={onOpenEquipment} onOpenSwap={onOpenSwap}
              onSelectVariant={onSelectTemplate} onStartWorkout={onStartWorkout} onOpenGentleDay={onOpenGentleDay}
              onStartMobilityQuick={onStartMobilityQuick} onClearRestDay={onClearRestDay} onEditTemplate={onEditTemplate}
              onRequestDeleteTemplate={onRequestDeleteTemplate} onOpenQuickSession={onOpenQuickSession}
              onOpenAiVariants={onOpenAiVariants} onOpenAiCreate={onOpenAiCreate} onOpenGuide={onOpenGuide}
              onHoverExercise={onHoverExercise} onSelectExercise={onSelectExercise}
            />
          </div>

          <aside className="tr-context-col min-w-0 space-y-3 border-t border-[var(--line)] pt-4 lg:sticky lg:top-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            <div className="flex items-center justify-between gap-3">
              <div className="w-full max-w-52" data-no-swipe="true">
                <SegmentedSubTabs
                  items={UTILITY_TABS} active={utilityTab} layoutId={tabsLayoutId} ariaLabel="Detalles de entreno"
                  onChange={(next) => { onClearDesktopMuscle(); setUtilityTab(next); }}
                />
              </div>
              <button type="button" onClick={onOpenHistory}
                className="tr-press inline-flex !min-h-9 !min-w-0 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]">
                <History size={13} aria-hidden="true" />
                <span>Historial</span>
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={utilityTab}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_EDITORIAL } }}
                exit={reduced ? { opacity: 1 } : { opacity: 0, y: -4, transition: { duration: 0.14, ease: EASE_EDITORIAL } }}
                className="space-y-3"
              >
                {utilityTab === 'body' ? (
                  <>
                    {selectedTemplate.kind !== 'mobility' && todayWellbeing !== 'rest' && (
                      <RoutineReadiness
                        compact
                        store={store}
                        template={selectedTemplate}
                        overrides={todayOverrides}
                        equipment={todayEquipment}
                        select={onSelectTemplate}
                        adapt={() => onStartWorkout(selectedTemplate, true)}
                      />
                    )}
                    <AnatomicalBodyMap
                      defaultMode="routine" muscleMap={muscleMap} routineMuscles={routineMuscles} focusedMuscles={focusedMuscles}
                      activeMuscle={isDesktop ? (desktopSelection?.muscle ?? null) : null} bodyModel={settings.bodyModel} onSelectMuscle={onSelectMuscle}
                    />
                  </>
                ) : (
                  <WeeklyBalanceStrip {...progress} onOpenHistory={onOpenHistory} />
                )}
              </motion.div>
            </AnimatePresence>
          </aside>
        </div>
      ) : (
        <div className="max-w-xl">
          <div className="flex flex-col items-start gap-4 py-4">
            {isDesktop ? (
              <p className="text-sm text-[var(--ink-soft)]">Crea tu primera rutina para empezar.</p>
            ) : (
              <button type="button" onClick={onOpenMobileSheet} className="inline-flex cursor-pointer items-center gap-1 text-xl font-semibold text-[var(--ink)]">
                Entreno <ChevronDown size={18} className="text-[var(--ink-soft)]" />
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="button" variant="primary" onClick={onNewTemplate} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm">
                <Plus size={14} /> Nueva rutina
              </Button>
              {onOpenAiCreate && (
                <button type="button" onClick={onOpenAiCreate}
                  className="inline-flex !min-h-9 !min-w-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--ink)] transition-colors hover:text-[var(--accent)]">
                  Crear con IA
                </button>
              )}
              {onOpenQuickSession && (
                <button type="button" onClick={onOpenQuickSession}
                  className="inline-flex !min-h-9 !min-w-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
                  <Plus size={13} aria-hidden="true" /> Sesión libre
                </button>
              )}
              <button type="button" onClick={store.loadOptionalStarterLibrary} className="cursor-pointer whitespace-nowrap text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
                Cargar 3 rutinas base
              </button>
              {onOpenGuide && (
                <button type="button" onClick={onOpenGuide} className="!min-h-9 !min-w-0 cursor-pointer whitespace-nowrap text-xs text-[var(--ink-soft)] underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--ink)]">
                  ¿Por dónde empiezo?
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {isDesktop && (
        <MuscleFeelPopover
          selection={desktopSelection}
          readiness={desktopSelection ? muscleMap[desktopSelection.muscle] : null}
          onSave={onSaveMuscleFeel} onClose={onClearDesktopMuscle}
        />
      )}
    </div>
  );
}
