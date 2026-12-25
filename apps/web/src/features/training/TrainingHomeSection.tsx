import { useMemo } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import {
  computeWeeklyPatternBalance,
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
  todayEquipment,
  todayOverrides,
  desktopSelection,
  onClearDesktopMuscle,
  onOpenEquipment,
  onOpenSwap,
  onSelectTemplate,
  onHoverTemplate,
  onOpenMobileSheet,
  onStartWorkout,
  onStartWarmup,
  onEditTemplate,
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
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  desktopSelection: DesktopMuscleSelection | null;
  onClearDesktopMuscle: () => void;
  onOpenEquipment: () => void;
  onOpenSwap: () => void;
  onSelectTemplate?: (id: string) => void;
  onHoverTemplate?: (id: string | null) => void;
  onOpenMobileSheet?: () => void;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onStartWarmup: (tpl: WorkoutTemplate) => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onNewTemplate: () => void;
  onSelectMuscle: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
  onSaveMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onOpenAdaptAi: (tpl: WorkoutTemplate) => void;
  onOpenHistory: () => void;
  onOpenTimerSetup: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  const { nextSession, muscleMap, settings, updateSettings } = store;

  const weeklyBalance = useMemo(
    () => computeWeeklyPatternBalance(store.sessions, store.exercises),
    [store.sessions, store.exercises],
  );
  const firstMobilityTpl = useMemo(
    () => store.templates.find((t) => t.kind === 'mobility') ?? null,
    [store.templates],
  );
  const fatiguedCount = useMemo(
    () => Object.values(muscleMap).filter((m) => m.state === 'fatigued').length,
    [muscleMap],
  );

  return (
    <div className="space-y-5 md:space-y-6">
      {isDesktop && onSelectTemplate && (
        <TrainingRoutineStrip
          templates={store.templates}
          selectedId={selectedTemplate?.id}
          nextTemplateId={nextSession.template?.id}
          schedulingMode={settings.schedulingMode}
          onSelect={onSelectTemplate}
          onHover={onHoverTemplate}
          onModeChange={(schedulingMode) => updateSettings({ schedulingMode })}
        />
      )}

      {selectedTemplate ? (
        <TrainingRoutineHeader
          store={store}
          template={selectedTemplate}
          isDesktop={isDesktop}
          todayEquipment={todayEquipment}
          todayOverrides={todayOverrides}
          fatiguedCount={fatiguedCount}
          firstMobilityTpl={firstMobilityTpl}
          onOpenMobileSheet={onOpenMobileSheet}
          onOpenEquipment={onOpenEquipment}
          onOpenSwap={onOpenSwap}
          onStartWorkout={onStartWorkout}
          onStartWarmup={onStartWarmup}
          onEditTemplate={onEditTemplate}
          onOpenAdaptAi={onOpenAdaptAi}
          onOpenHistory={onOpenHistory}
          onOpenTimerSetup={onOpenTimerSetup}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          {isDesktop ? (
            <p className="text-sm text-[var(--ink-soft)]">Crea tu primera rutina para empezar.</p>
          ) : (
            <button type="button" onClick={onOpenMobileSheet} className="inline-flex cursor-pointer items-center gap-1 text-xl font-semibold text-[var(--ink)]">
              Entreno <ChevronDown size={18} className="text-[var(--ink-soft)]" />
            </button>
          )}
          <div className="flex items-center gap-3">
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
