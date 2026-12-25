import { AnimatePresence } from 'motion/react';
import type {
  CalisthenicsExercise,
  MuscleGroup,
  TimerPresetConfig,
  TodayEquipmentSelection,
  TrainingMediaLink,
  TrainingWikiNote,
  WorkoutKind,
  WorkoutTemplate,
} from '@laifos/core';
import { ExerciseEditorSheet } from './ExerciseEditorSheet';
import { GentleDaySheet } from './GentleDaySheet';
import { MuscleFeelSheet } from './MuscleFeelSheet';
import { RoutineBuilderSheet } from './RoutineBuilderSheet';
import { SharedVideoInboxSheet } from './SharedVideoInboxSheet';
import { TimerSetupSheet } from './TimerSetupSheet';
import { TodayEquipmentSheet } from './TodayEquipmentSheet';
import { TodaySwapSheet } from './TodaySwapSheet';
import { TrainingAiSheet, type TrainingAiMode } from './TrainingAiSheet';
import { TrainingConfirmDeleteSheet, type ConfirmDeleteSpec } from './TrainingConfirmDeleteSheet';
import { TrainingHistorySheet } from './TrainingHistorySheet';
import { WarmupEditorSheet } from './WarmupEditorSheet';
import type { TrainingSidebarSection } from './TrainingSidebar';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from './types';

export function TrainingOverlays({
  store,
  ai,
  muscleSheet,
  setMuscleSheet,
  historyOpen,
  setHistoryOpen,
  timerSetupOpen,
  setTimerSetupOpen,
  equipmentOpen,
  setEquipmentOpen,
  todayEquipment,
  onChangeTodayEquipment,
  swapOpen,
  setSwapOpen,
  swapTemplate,
  swapOverrides,
  onSelectSwapOverride,
  gentleOpen,
  setGentleOpen,
  onLightSession,
  onMobilityQuick,
  onRestDay,
  onStartTimer,
  editingExercise,
  setEditingExercise,
  editingTemplate,
  setEditingTemplate,
  warmupEditorOpen,
  setWarmupEditorOpen,
  warmupTemplate,
  confirmDeleteSpec,
  setConfirmDeleteSpec,
  incomingShare,
  onClearIncomingShare,
  aiSheet,
  setAiSheet,
  prefill,
  setPrefill,
  setSection,
  setSelectedExId,
  setSelectedTplId,
  setSelectedNoteId,
  setEditingNote,
  quickCreateExercise,
  ensureExercises,
  attachSharedLink,
  onStartAdapted,
}: {
  store: TrainingStore;
  ai?: TrainingAiContext;
  muscleSheet: MuscleGroup | null;
  setMuscleSheet: (m: MuscleGroup | null) => void;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  timerSetupOpen: boolean;
  setTimerSetupOpen: (open: boolean) => void;
  equipmentOpen: boolean;
  setEquipmentOpen: (open: boolean) => void;
  todayEquipment: TodayEquipmentSelection;
  onChangeTodayEquipment: (next: TodayEquipmentSelection) => void;
  swapOpen: boolean;
  setSwapOpen: (open: boolean) => void;
  swapTemplate: WorkoutTemplate | null;
  swapOverrides: Readonly<Record<number, string>>;
  onSelectSwapOverride: (idx: number, replacementId: string | null) => void;
  gentleOpen: boolean;
  setGentleOpen: (open: boolean) => void;
  onLightSession: () => void;
  onMobilityQuick: () => void;
  onRestDay: () => void;
  onStartTimer: (config: TimerPresetConfig, title?: string) => void;
  editingExercise: CalisthenicsExercise | 'new' | null;
  setEditingExercise: (ex: CalisthenicsExercise | 'new' | null) => void;
  editingTemplate: WorkoutTemplate | 'new' | null;
  setEditingTemplate: (tpl: WorkoutTemplate | 'new' | null) => void;
  warmupEditorOpen: boolean;
  setWarmupEditorOpen: (open: boolean) => void;
  warmupTemplate: WorkoutTemplate | null;
  confirmDeleteSpec: ConfirmDeleteSpec | null;
  setConfirmDeleteSpec: (spec: ConfirmDeleteSpec | null) => void;
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  aiSheet: { mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null;
  setAiSheet: (s: { mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null) => void;
  prefill: { links: TrainingMediaLink[]; title: string } | null;
  setPrefill: (p: { links: TrainingMediaLink[]; title: string } | null) => void;
  setSection: (s: TrainingSidebarSection) => void;
  setSelectedExId: (id: string) => void;
  setSelectedTplId: (id: string) => void;
  setSelectedNoteId: (id: string) => void;
  setEditingNote: (note: TrainingWikiNote | 'new' | null) => void;
  quickCreateExercise: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
  ensureExercises: (list: readonly CalisthenicsExercise[]) => void;
  attachSharedLink: (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => void;
  onStartAdapted: (tpl: WorkoutTemplate) => void;
}) {
  return (
    <AnimatePresence>
      {muscleSheet && (
        <MuscleFeelSheet
          muscle={muscleSheet}
          readiness={store.muscleMap[muscleSheet]}
          onSave={store.logMuscleFeel}
          onClose={() => setMuscleSheet(null)}
        />
      )}

      {historyOpen && (
        <TrainingHistorySheet
          sessions={store.sessions}
          onDeleteSession={store.deleteSession}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {warmupEditorOpen && (
        <WarmupEditorSheet
          template={warmupTemplate}
          settings={store.settings}
          exercises={store.exercises}
          onSaveRoutineWarmup={store.saveTemplate}
          onSaveGlobalWarmup={(globalWarmup) => store.updateSettings({ globalWarmup })}
          onClose={() => setWarmupEditorOpen(false)}
        />
      )}

      {confirmDeleteSpec && (
        <TrainingConfirmDeleteSheet
          spec={confirmDeleteSpec}
          onClose={() => setConfirmDeleteSpec(null)}
        />
      )}

      {timerSetupOpen && (
        <TimerSetupSheet
          savedTimers={store.timers}
          onStart={onStartTimer}
          onSaveTimer={store.saveTimer}
          onDeleteTimer={store.deleteTimer}
          onClose={() => setTimerSetupOpen(false)}
        />
      )}

      {equipmentOpen && (
        <TodayEquipmentSheet
          value={todayEquipment}
          onChange={onChangeTodayEquipment}
          onClose={() => setEquipmentOpen(false)}
        />
      )}

      {swapOpen && swapTemplate && (
        <TodaySwapSheet
          template={swapTemplate}
          exercises={store.exercises}
          todayEquipment={todayEquipment}
          overrides={swapOverrides}
          onSelectOverride={onSelectSwapOverride}
          onClose={() => setSwapOpen(false)}
        />
      )}

      {gentleOpen && (
        <GentleDaySheet
          onLightSession={onLightSession}
          onMobility={onMobilityQuick}
          onRestDay={onRestDay}
          onClose={() => setGentleOpen(false)}
        />
      )}

      {editingExercise && (
        <ExerciseEditorSheet
          exercise={editingExercise === 'new' ? null : editingExercise}
          allExercises={store.exercises}
          bodyModel={store.settings.bodyModel}
          initialMediaLinks={editingExercise === 'new' ? prefill?.links : undefined}
          initialTitle={editingExercise === 'new' ? prefill?.title : undefined}
          onSave={(ex) => {
            store.saveExercise(ex);
            setSelectedExId(ex.id);
          }}
          onDelete={store.deleteExercise}
          onClose={() => setEditingExercise(null)}
        />
      )}

      {editingTemplate && (
        <RoutineBuilderSheet
          template={editingTemplate === 'new' ? null : editingTemplate}
          exercises={store.exercises}
          nextOrderIndex={store.templates.length}
          initialMediaLinks={editingTemplate === 'new' ? prefill?.links : undefined}
          initialTitle={editingTemplate === 'new' ? prefill?.title : undefined}
          onSave={(tpl) => {
            store.saveTemplate(tpl);
            setSelectedTplId(tpl.id);
          }}
          onDelete={store.deleteTemplate}
          onOpenWarmup={() => {
            setEditingTemplate(null);
            setWarmupEditorOpen(true);
          }}
          onQuickCreateExercise={quickCreateExercise}
          onEnsureExercises={ensureExercises}
          onOpenAiRotation={
            ai
              ? () => {
                  setEditingTemplate(null);
                  setAiSheet({ mode: 'rotation' });
                }
              : undefined
          }
          onClose={() => setEditingTemplate(null)}
        />
      )}

      {incomingShare && (
        <SharedVideoInboxSheet
          shared={incomingShare}
          exercises={store.exercises}
          templates={store.templates}
          wikiNotes={store.wikiNotes}
          onAttachToExisting={attachSharedLink}
          onCreateNew={(kind, link, title) => {
            setPrefill({ links: [link], title });
            if (kind === 'exercise') {
              setSection('exercises');
              setEditingExercise('new');
            } else if (kind === 'routine') {
              setSection('routines');
              setEditingTemplate('new');
            } else {
              setSection('notes');
              setEditingNote('new');
            }
          }}
          onClose={() => onClearIncomingShare?.()}
        />
      )}

      {aiSheet && ai && (
        <TrainingAiSheet
          mode={aiSheet.mode}
          ai={ai}
          template={aiSheet.tpl}
          exercises={store.exercises}
          muscleMap={store.muscleMap}
          settings={store.settings}
          todayEquipment={todayEquipment}
          onStartAdapted={onStartAdapted}
          onApplyRotation={(tpls) => {
            const offset = store.templates.length;
            tpls.forEach((tpl, i) => store.saveTemplate({ ...tpl, orderIndex: offset + i }));
          }}
          onSaveWikiDraft={(note) => {
            store.saveWikiNote(note);
            setSelectedNoteId(note.id);
            setSection('notes');
          }}
          onClose={() => setAiSheet(null)}
        />
      )}
    </AnimatePresence>
  );
}
