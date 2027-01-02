import { AnimatePresence } from 'motion/react';
import { ExerciseEditorSheet } from './ExerciseEditorSheet';
import { GentleDaySheet } from './GentleDaySheet';
import { MuscleFeelSheet } from './MuscleFeelSheet';
import { QuickSessionSheet } from './QuickSessionSheet';
import { RoutineBuilderSheet } from './RoutineBuilderSheet';
import { SharedVideoInboxSheet } from './SharedVideoInboxSheet';
import { TimerSetupSheet } from './TimerSetupSheet';
import { TodayEquipmentSheet } from './TodayEquipmentSheet';
import { TodaySwapSheet } from './TodaySwapSheet';
import { TrainingAiSheet } from './TrainingAiSheet';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { TrainingHistorySheet } from './TrainingHistorySheet';
import { WarmupEditorSheet } from './WarmupEditorSheet';
import type { TrainingOverlaysProps } from './trainingOverlaysTypes';

export function TrainingOverlays({
  store,
  ai,
  linkedHabit,
  muscleSheet,
  setMuscleSheet,
  historyOpen,
  setHistoryOpen,
  quickSessionOpen,
  setQuickSessionOpen,
  onSaveQuickSession,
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
}: TrainingOverlaysProps) {
  const linkedHabitSummaryText = linkedHabit
    ? linkedHabit.quotaLabel
      ? `${linkedHabit.label} (${linkedHabit.quotaLabel})`
      : linkedHabit.label
    : null;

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
          exercises={store.exercises}
          linkedHabitLabel={linkedHabit?.label}
          onUpdateSession={store.saveSession}
          onDeleteSession={store.deleteSession}
          onOpenQuickSession={() => setQuickSessionOpen(true)}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {quickSessionOpen && (
        <QuickSessionSheet ai={ai}
          exercises={store.exercises}
          sessions={store.sessions}
          linkedHabitSummary={
            linkedHabit ? { label: linkedHabit.label, quotaLabel: linkedHabit.quotaLabel } : undefined
          }
          onSave={onSaveQuickSession}
          onClose={() => setQuickSessionOpen(false)}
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
          ai={ai}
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
                  setAiSheet({ mode: 'variants', tpl: null });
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
          linkedHabitSummary={linkedHabitSummaryText}
          orderIndexStart={store.templates.length}
          onStartAdapted={onStartAdapted}
          onApplyRotation={(tpls) => {
            const offset = store.templates.length;
            tpls.forEach((tpl, i) => store.saveTemplate({ ...tpl, orderIndex: offset + i }));
          }}
          onApplyTemplates={(tpls) => {
            tpls.forEach((tpl) => store.saveTemplate(tpl));
            if (tpls[0]) setSelectedTplId(tpls[0].id);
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
