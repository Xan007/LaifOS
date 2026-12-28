import { useMemo } from 'react';
import { ChevronDown, Plus, Timer } from 'lucide-react';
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
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import {
  AnatomicalBodyMap,
  type MuscleClickAnchor,
  type RoutineMuscleHighlight,
} from './AnatomicalBodyMap';
import { MuscleFeelPopover, type DesktopMuscleSelection } from './MuscleFeelPopover';
import { TrainingRoutineHeader } from './TrainingRoutineHeader';
import { TrainingRoutineStrip } from './TrainingRoutineStrip';
import { WeeklyBalanceStrip } from './WeeklyBalanceStrip';
import type { TrainingStore } from './types';

export function TrainingHomeSection({
  store,
  selectedTemplate,
  routineMuscles,
  focusedMuscles,
  todayWellbeing,
  todayEquipment,
  todayOverrides,
  warmupChecked,
  onToggleWarmup,
  onOpenWarmup,
  onClearTodayEquipment,
  desktopSelection,
  onClearDesktopMuscle,
  onOpenEquipment,
  onOpenSwap,
  onSelectTemplate,
  onHoverTemplate,
  onHoverExercise,
  onSelectExercise,
  onOpenMobileSheet,
  onStartWorkout,
  onOpenGentleDay,
  onStartMobilityQuick,
  onClearRestDay,
  onEditTemplate,
  onRequestDeleteTemplate,
  onNewTemplate,
  onSelectMuscle,
  onSaveMuscleFeel,
  onOpenHistory,
  onOpenTimerSetup,
  onOpenQuickSession,
  onOpenGuide,
}: {
  store: TrainingStore;
  selectedTemplate: WorkoutTemplate | null;
  routineMuscles: RoutineMuscleHighlight;
  focusedMuscles: RoutineMuscleHighlight | null;
  todayWellbeing: DailyWellbeingStatus;
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  warmupChecked: boolean;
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
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onOpenGentleDay: () => void;
  onStartMobilityQuick: () => void;
  onClearRestDay: () => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
  onNewTemplate: () => void;
  onSelectMuscle: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
  onSaveMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onOpenHistory: () => void;
  onOpenTimerSetup: () => void;
  onOpenQuickSession?: () => void;
  onOpenGuide?: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  const { nextSession, muscleMap, settings } = store;

  const progress = useMemo(
    () => computeTrainingProgress(store.sessions, store.exercises),
    [store.sessions, store.exercises],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {onSelectTemplate && store.templates.length > 0 && (
            <TrainingRoutineStrip
              templates={store.templates}
              selectedId={selectedTemplate?.id}
              nextTemplateId={nextSession.template?.id}
              schedulingMode={settings.schedulingMode}
              onSelect={onSelectTemplate}
              onHover={onHoverTemplate}
            />
          )}
        </div>
        <button
          type="button"
          onClick={onOpenTimerSetup}
          className="tr-press inline-flex !min-h-10 !min-w-0 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)] hover:text-[var(--accent)] md:hidden"
        >
          <Timer size={13} aria-hidden="true" />
          <span>Timer libre</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-10">
        {selectedTemplate ? (
          <TrainingRoutineHeader
            store={store}
            template={selectedTemplate}
            isDesktop={isDesktop}
            todayWellbeing={todayWellbeing}
            todayEquipment={todayEquipment}
            todayOverrides={todayOverrides}
            warmupChecked={warmupChecked}
            onToggleWarmup={onToggleWarmup}
            onOpenWarmup={onOpenWarmup}
            onClearTodayEquipment={onClearTodayEquipment}
            onOpenMobileSheet={onOpenMobileSheet}
            onOpenEquipment={onOpenEquipment}
            onOpenSwap={onOpenSwap}
            onStartWorkout={onStartWorkout}
            onOpenGentleDay={onOpenGentleDay}
            onStartMobilityQuick={onStartMobilityQuick}
            onClearRestDay={onClearRestDay}
            onEditTemplate={onEditTemplate}
            onRequestDeleteTemplate={onRequestDeleteTemplate}
            onOpenTimerSetup={onOpenTimerSetup}
            onOpenQuickSession={onOpenQuickSession}
            onOpenGuide={onOpenGuide}
            onHoverExercise={onHoverExercise}
            onSelectExercise={onSelectExercise}
          />
        ) : (
          <div className="flex flex-col items-start gap-4 py-4">
            {isDesktop ? (
              <p className="text-sm text-[var(--ink-soft)]">Crea tu primera rutina para empezar.</p>
            ) : (
              <button type="button" onClick={onOpenMobileSheet} className="inline-flex cursor-pointer items-center gap-1 text-xl font-semibold text-[var(--ink)]">
                Entreno <ChevronDown size={18} className="text-[var(--ink-soft)]" />
              </button>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="primary" onClick={onNewTemplate} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm">
                <Plus size={14} /> Nueva rutina
              </Button>
              {onOpenQuickSession && (
                <button
                  type="button"
                  onClick={onOpenQuickSession}
                  className="inline-flex !min-h-9 !min-w-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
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
        )}

        <AnatomicalBodyMap defaultMode="routine"
          muscleMap={muscleMap}
          routineMuscles={routineMuscles}
          focusedMuscles={focusedMuscles}
          activeMuscle={isDesktop ? (desktopSelection?.muscle ?? null) : null}
          bodyModel={settings.bodyModel}
          onSelectMuscle={onSelectMuscle}
        />
      </div>

      <WeeklyBalanceStrip {...progress} onOpenHistory={onOpenHistory} />

      {isDesktop && (
        <MuscleFeelPopover
          selection={desktopSelection}
          readiness={desktopSelection ? muscleMap[desktopSelection.muscle] : null}
          onSave={onSaveMuscleFeel}
          onClose={onClearDesktopMuscle}
        />
      )}
    </div>
  );
}
