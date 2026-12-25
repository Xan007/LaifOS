import { useMemo } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import {
  computeWeeklyPatternBalance,
  type CalisthenicsExercise,
  type DailyWellbeingStatus,
  type MuscleFeelStatus,
  type MuscleGroup,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { AnatomicalBodyMap, type MuscleClickAnchor } from './AnatomicalBodyMap';
import { MuscleFeelPopover, type DesktopMuscleSelection } from './MuscleFeelPopover';
import { TrainingRoutineHeader } from './TrainingRoutineHeader';
import { TrainingRoutineStrip } from './TrainingRoutineStrip';
import { WeeklyBalanceStrip } from './WeeklyBalanceStrip';
import type { TrainingStore } from './types';

export function TrainingHomeSection({
  store,
  selectedTemplate,
  previewMuscles,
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
  onStartFreeSession,
  onOpenGentleDay,
  onStartMobilityQuick,
  onClearRestDay,
  onEditTemplate,
  onRequestDeleteTemplate,
  onNewTemplate,
  onSelectMuscle,
  onSaveMuscleFeel,
  onOpenAdaptAi,
  onOpenHistory,
  onOpenTimerSetup,
}: {
  store: TrainingStore;
  selectedTemplate: WorkoutTemplate | null;
  previewMuscles: readonly MuscleGroup[];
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
  onStartFreeSession: () => void;
  onOpenGentleDay: () => void;
  onStartMobilityQuick: () => void;
  onClearRestDay: () => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
  onNewTemplate: () => void;
  onSelectMuscle: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
  onSaveMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onOpenAdaptAi: (tpl: WorkoutTemplate) => void;
  onOpenHistory: () => void;
  onOpenTimerSetup: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  const { nextSession, muscleMap, settings } = store;

  const weeklyBalance = useMemo(
    () => computeWeeklyPatternBalance(store.sessions, store.exercises),
    [store.sessions, store.exercises],
  );

  return (
    <div className="space-y-6">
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
            onStartFreeSession={onStartFreeSession}
            onOpenGentleDay={onOpenGentleDay}
            onStartMobilityQuick={onStartMobilityQuick}
            onClearRestDay={onClearRestDay}
            onEditTemplate={onEditTemplate}
            onRequestDeleteTemplate={onRequestDeleteTemplate}
            onOpenAdaptAi={onOpenAdaptAi}
            onOpenHistory={onOpenHistory}
            onOpenTimerSetup={onOpenTimerSetup}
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
              <button type="button" onClick={store.loadOptionalStarterLibrary} className="cursor-pointer whitespace-nowrap text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
                Cargar 3 rutinas base
              </button>
            </div>
          </div>
        )}

        <AnatomicalBodyMap
          muscleMap={muscleMap}
          previewMuscles={previewMuscles}
          activeMuscle={isDesktop ? (desktopSelection?.muscle ?? null) : null}
          bodyModel={settings.bodyModel}
          onSelectMuscle={onSelectMuscle}
        />
      </div>

      <WeeklyBalanceStrip balance={weeklyBalance} />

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
