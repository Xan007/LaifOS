import { Activity, lazy, Suspense } from 'react';
import { createDailyWellbeing } from '@laifos/core';
import { Skeleton } from '../../components/ui/Skeleton';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { remember } from '../../lib/recentActivity';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { useTrainingViewState } from './hooks/useTrainingViewState';
import { TrainingDetailPane } from './TrainingDetailPane';
import { TrainingFocusSurface } from './TrainingFocusSurface';
import { TrainingHomeSection } from './TrainingHomeSection';
import { TrainingMobileList } from './TrainingMobileList';
import { TrainingResumeList } from './TrainingResumeList';
import { TrainingSectionNav } from './TrainingSectionNav';
import { TrainingMobileSheet, useTrainingHeader } from './TrainingShellChrome';
import type { TrainingSidebarSection } from './TrainingSidebar';
import type { LinkedTrainingHabitBridge, SharedTrainingLink, TrainingAiContext, TrainingStore } from './types';
import { WorkoutCheck } from './WorkoutCheck';
import './training.css';

const TrainingOverlays = lazy(() => import('./TrainingOverlays').then((m) => ({ default: m.TrainingOverlays })));

export type { LinkedTrainingHabitBridge } from './types';

export interface TrainingViewProps {
  store: TrainingStore;
  ai?: TrainingAiContext;
  section?: TrainingSidebarSection;
  onSectionChange?: (next: TrainingSidebarSection) => void;
  linkedHabit?: LinkedTrainingHabitBridge;
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  onFocusSessionChange?: (active: boolean) => void;
  onSimulateShare?: () => void;
}

export function TrainingView({
  store, ai, section: controlledSection, onSectionChange, linkedHabit,
  incomingShare, onClearIncomingShare, onFocusSessionChange, onSimulateShare,
}: TrainingViewProps) {
  const { isDesktop } = useWorkspaceShell();
  const s = useTrainingViewState({ store, isDesktop, controlledSection, onSectionChange, linkedHabit, onFocusSessionChange });

  useTrainingHeader({
    inFocus: s.inFocus, section: s.section, setSection: s.setSection, store,
    selectedExercise: s.selectedExercise, selectedNote: s.selectedNote, fromRoutine: s.fromRoutine,
    desktopDetailOpen: s.desktopDetailOpen, setDesktopDetailOpen: s.setDesktopDetailOpen,
    editingNote: s.editingNote, setEditingNote: s.setEditingNote,
    onNewTemplate: () => { s.setPrefill(null); s.setEditingTemplate('new'); },
    onNewExercise: () => { s.setPrefill(null); s.setEditingExercise('new'); },
    onNewNote: () => { s.setPrefill(null); s.setEditingNote('new'); },
    onOpenTimerSetup: () => s.setTimerSetupOpen(true),
  });

  if (store.loadFailed) {
    return <p role="alert" className="py-10 text-center text-sm text-[var(--ink-soft)]">No se pudieron cargar tus datos de entrenamiento.</p>;
  }
  if (s.inFocus) {
    return (
      <TrainingFocusSurface
        store={store} linkedHabit={linkedHabit}
        activeWorkout={s.activeWorkout} activeTimer={s.activeTimer} finishedState={s.finishedState}
        onClearWorkout={() => s.setActiveWorkout(null)} onClearTimer={() => s.setActiveTimer(null)} onClearFinished={() => s.setFinishedState(null)}
        onLaunchTemplate={(template, warmedUp, gentle) => s.setActiveWorkout({ template, warmedUp, gentle })}
        onFinishSession={s.setFinishedState} onQuickCreateExercise={s.quickCreateExercise}
      />
    );
  }

  const showList = s.section !== 'routines' && !s.editingNote && (isDesktop ? !s.desktopDetailOpen : s.mobileSubView === 'list');
  const showSectionNav = !s.editingNote && (isDesktop || s.section === 'routines' || s.mobileSubView === 'list');
  const hasAnyOverlay = Boolean(
    s.muscleSheet || s.historyOpen || s.quickSessionOpen || s.warmupEditorOpen || s.confirmDeleteSpec ||
    s.timerSetupOpen || s.equipmentOpen || s.swapOpen || s.gentleOpen || s.editingExercise ||
    s.editingTemplate || incomingShare || s.aiSheet,
  );

  return (
    <div className="training-scope mx-auto w-full max-w-6xl">
      {showSectionNav && (
        <TrainingSectionNav
          section={s.section} onSelect={s.setSection} onOpenTimerSetup={() => s.setTimerSetupOpen(true)}
          onNewTemplate={() => { s.setPrefill(null); s.setEditingTemplate('new'); }}
          onNewExercise={() => { s.setPrefill(null); s.setEditingExercise('new'); }}
          onNewNote={() => { s.setPrefill(null); s.setEditingNote('new'); }}
        />
      )}
      {!s.editingNote && <TrainingResumeList workout={s.setActiveWorkout} timer={s.setActiveTimer} confirm={s.setConfirmDeleteSpec} />}
      {s.check && <WorkoutCheck template={s.check} exercises={store.exercises} equipment={s.todayEquipment} close={() => s.setCheck(null)} start={s.startChecked} />}
      {store.writeFailed && <p role="alert" className="mb-3 text-xs text-[var(--tr-muscle-pain)]">No se pudo guardar el cambio de entrenamiento.</p>}

      {s.section === 'routines' ? (
        <TrainingHomeSection
          store={store} selectedTemplate={s.selectedTemplate} routineMuscles={s.routineMuscles} focusedMuscles={s.focusedMuscles}
          todayWellbeing={s.todayWellbeing} todayEquipment={s.todayEquipment} todayOverrides={s.currentOverrides}
          warmupChecked={s.warmupChecked} linkedHabit={linkedHabit}
          onToggleWarmup={s.toggleWarmupChecked} onOpenWarmup={() => s.setWarmupEditorOpen(true)}
          onClearTodayEquipment={() => s.setTodayEquipment(null)}
          desktopSelection={s.desktopSelection} onClearDesktopMuscle={() => s.setDesktopSelection(null)}
          onOpenEquipment={() => s.setEquipmentOpen(true)} onOpenSwap={() => s.setSwapOpen(true)}
          onSelectTemplate={(id) => { s.setHoveredTplId(null); s.setHoveredEx(null); s.setSelectedTplId(id); }}
          onHoverTemplate={s.setHoveredTplId} onHoverExercise={s.setHoveredEx}
          onSelectExercise={(id) => { s.setSelectedExId(id); s.setSection('exercises'); s.setFromRoutine(true); s.setDesktopDetailOpen(true); s.setMobileSubView('detail'); }}
          onOpenMobileSheet={() => s.setMobileSheetOpen(true)} onStartWorkout={s.handlePrimaryStart}
          onOpenGentleDay={() => s.setGentleOpen(true)} onStartMobilityQuick={s.startMobilityQuick}
          onClearRestDay={() => store.updateSettings({ dailyWellbeing: createDailyWellbeing('normal') })}
          onEditTemplate={(tpl) => { s.setPrefill(null); s.setEditingTemplate(tpl); }}
          onRequestDeleteTemplate={(tpl) => s.setConfirmDeleteSpec({
            title: '¿Borrar esta rutina?', description: `Se eliminará "${tpl.name}". Tu historial de sesiones guardadas se mantiene intacto.`,
            confirmLabel: 'Borrar rutina', onConfirm: () => { store.deleteTemplate(tpl.id); void remember('routine'); s.setSelectedTplId(undefined); },
          })}
          onNewTemplate={() => { s.setPrefill(null); s.setEditingTemplate('new'); }}
          onSelectMuscle={(m, anchor) => {
            if (!isDesktop) { s.setMuscleSheet(m); return; }
            s.setDesktopSelection((prev) => prev?.muscle === m ? null : { muscle: m, x: anchor?.x ?? Math.round(window.innerWidth / 2), y: anchor?.y ?? Math.round(window.innerHeight / 2) });
          }}
          onSaveMuscleFeel={store.logMuscleFeel} onOpenHistory={() => s.setHistoryOpen(true)}
          onOpenQuickSession={() => s.setQuickSessionOpen(true)}
          onOpenAiVariants={ai ? (tpl) => s.setAiSheet({ mode: 'variants', tpl }) : undefined}
          onOpenAiCreate={ai ? () => s.setAiSheet({ mode: 'variants', tpl: null }) : undefined}
          onOpenGuide={s.handleOpenGuide}
        />
      ) : (showList || (s.section === 'exercises' && !s.fromRoutine)) && (
        <Activity mode={showList ? 'visible' : 'hidden'}>
          <TrainingMobileList
            saveExercise={store.saveExercise} bodyModel={store.settings.bodyModel} ai={ai} openGuide={s.openGuide}
            kind={s.section === 'exercises' ? 'exercises' : 'notes'} desktop={isDesktop} embedded exercises={store.exercises} notes={store.wikiNotes}
            onSelectExercise={(id) => { s.setFromRoutine(false); s.setSelectedExId(id); s.setMobileSubView('detail'); s.setDesktopDetailOpen(true); }}
            onSelectNote={(id) => { s.setSelectedNoteId(id); s.setMobileSubView('detail'); s.setDesktopDetailOpen(true); }}
            onNewExercise={() => { s.setPrefill(null); s.setEditingExercise('new'); }}
            onNewNote={() => { s.setPrefill(null); s.setEditingNote('new'); }}
            onBackToHome={() => s.setSection('routines')}
          />
        </Activity>
      )}

      {s.section !== 'routines' && !showList && (
        <TrainingDetailPane
          section={s.section} fromRoutine={s.fromRoutine} store={store} selectedExercise={s.selectedExercise}
          selectedNote={s.selectedNote} editingNote={s.editingNote} prefillLinks={s.prefill?.links} hasAi={Boolean(ai)}
          onBackFromExercise={s.backFromExercise} onEditExercise={(ex) => { s.setPrefill(null); s.setEditingExercise(ex); }}
          onDeleteExercise={(id) => { store.deleteExercise(id); s.setSelectedExId(undefined); }}
          onSelectExercise={s.setSelectedExId}
          onSaveNote={(note) => { store.saveWikiNote(note); s.setSelectedNoteId(note.id); }}
          onDoneEditingNote={(savedId) => { if (savedId) { s.setSelectedNoteId(savedId); s.setDesktopDetailOpen(true); } s.setEditingNote(null); }}
          onBackFromNote={() => { s.setMobileSubView('list'); s.setDesktopDetailOpen(false); }}
          onEditNote={s.setEditingNote}
          onDeleteNote={(id) => { store.deleteWikiNote(id); s.setSelectedNoteId(undefined); s.setDesktopDetailOpen(false); }}
          onAskAiWiki={() => s.setAiSheet({ mode: 'wiki' })}
        />
      )}

      {!isDesktop && (
        <TrainingMobileSheet
          open={s.mobileSheetOpen} onClose={() => s.setMobileSheetOpen(false)} section={s.section} onSectionChange={s.setSection}
          store={store} selectedTemplateId={s.selectedTemplate?.id} selectedExerciseId={s.selectedExercise?.id} selectedNoteId={s.selectedNote?.id}
          onSelectTemplate={(id) => { s.setHoveredTplId(null); s.setSelectedTplId(id); s.setSection('routines'); }}
          onHoverTemplate={s.setHoveredTplId} onNewTemplate={() => { s.setPrefill(null); s.setEditingTemplate('new'); }}
          onSelectExercise={(id) => { s.setSelectedExId(id); s.setSection('exercises'); s.setMobileSubView('detail'); }}
          onNewExercise={() => { s.setPrefill(null); s.setEditingExercise('new'); }}
          onSelectNote={(id) => { s.setSelectedNoteId(id); s.setEditingNote(null); s.setSection('notes'); s.setMobileSubView('detail'); }}
          onNewNote={() => { s.setPrefill(null); s.setEditingNote('new'); }}
          onOpenMobileSection={(next) => { s.setSection(next); s.setMobileSubView('list'); }}
          onOpenTimerSetup={() => s.setTimerSetupOpen(true)} onSimulateShare={onSimulateShare}
        />
      )}

      {hasAnyOverlay && (
        <Suspense fallback={<Skeleton kind="training" />}>
          <TrainingOverlays
            store={store} ai={ai} linkedHabit={linkedHabit} muscleSheet={s.muscleSheet} setMuscleSheet={s.setMuscleSheet}
            historyOpen={s.historyOpen} setHistoryOpen={s.setHistoryOpen}
            quickSessionOpen={s.quickSessionOpen} setQuickSessionOpen={s.setQuickSessionOpen} onSaveQuickSession={s.handleSaveQuickSession}
            timerSetupOpen={s.timerSetupOpen} setTimerSetupOpen={s.setTimerSetupOpen}
            equipmentOpen={s.equipmentOpen} setEquipmentOpen={s.setEquipmentOpen} todayEquipment={s.todayEquipment} onChangeTodayEquipment={s.setTodayEquipment}
            swapOpen={s.swapOpen} setSwapOpen={s.setSwapOpen} swapTemplate={s.selectedTemplate} swapOverrides={s.currentOverrides}
            onSelectSwapOverride={(idx, replacementId) => s.selectedTemplate && s.setOverride(s.selectedTemplate.id, idx, replacementId)}
            gentleOpen={s.gentleOpen} setGentleOpen={s.setGentleOpen} onLightSession={s.startLightSession} onMobilityQuick={s.startMobilityQuick}
            onRestDay={() => store.updateSettings({ dailyWellbeing: createDailyWellbeing('rest') })}
            onStartTimer={(config, title) => { unlockWorkoutAudio(); const preset = { title: title || 'Timer', config }; void remember('preset', preset); s.setActiveTimer({ ...preset, variant: 'timer' }); }}
            editingExercise={s.editingExercise} setEditingExercise={s.setEditingExercise} editingTemplate={s.editingTemplate} setEditingTemplate={s.setEditingTemplate}
            warmupEditorOpen={s.warmupEditorOpen} setWarmupEditorOpen={s.setWarmupEditorOpen} warmupTemplate={s.selectedTemplate}
            confirmDeleteSpec={s.confirmDeleteSpec} setConfirmDeleteSpec={s.setConfirmDeleteSpec}
            incomingShare={incomingShare} onClearIncomingShare={onClearIncomingShare} aiSheet={s.aiSheet} setAiSheet={s.setAiSheet} prefill={s.prefill} setPrefill={s.setPrefill}
            setSection={s.setSection} setSelectedExId={s.setSelectedExId} setSelectedTplId={s.setSelectedTplId} setSelectedNoteId={s.setSelectedNoteId} setEditingNote={s.setEditingNote}
            quickCreateExercise={s.quickCreateExercise} ensureExercises={s.ensureExercises} attachSharedLink={s.attachSharedLink}
            onStartAdapted={(tpl) => s.setActiveWorkout({ template: tpl, warmedUp: false })}
          />
        </Suspense>
      )}
    </div>
  );
}
