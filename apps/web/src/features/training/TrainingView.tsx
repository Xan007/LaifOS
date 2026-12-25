import { useEffect, useMemo, useState } from 'react';
import {
  buildCircuitPresetFromTemplate,
  buildTodayAdjustedTemplate,
  getTemplatePrimaryMuscles,
  type CalisthenicsExercise,
  type MuscleGroup,
  type TimerPresetConfig,
  type TrainingMediaLink,
  type TrainingWikiNote,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { FocusWorkspaceLayout, useIsDesktop } from '../../components/layout/FocusWorkspaceLayout';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { useBackHandler } from '../../lib/navigation-history';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { ExerciseDetailView } from './ExerciseDetailView';
import { useTodayEquipment } from './hooks/useTodayEquipment';
import type { TrainingAiMode } from './TrainingAiSheet';
import { TrainingHomeSection } from './TrainingHomeSection';
import { TrainingMobileList } from './TrainingMobileList';
import { TrainingOverlays } from './TrainingOverlays';
import { TrainingSidebar, type TrainingSidebarSection } from './TrainingSidebar';
import { WikiReadView } from './WikiReadView';
import { WikiWriteView } from './WikiWriteView';
import { WorkoutSummaryView } from './WorkoutSummaryView';
import { WorkoutTimerView } from './WorkoutTimerView';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from './types';
import './training.css';

export interface TrainingViewProps {
  store: TrainingStore;
  ai?: TrainingAiContext;
  linkedHabit?: { id: string; label: string; onPlantLeaf: () => void };
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  onFocusSessionChange?: (active: boolean) => void;
  onSimulateShare?: () => void;
}

export function TrainingView({
  store, ai, linkedHabit, incomingShare, onClearIncomingShare, onFocusSessionChange, onSimulateShare,
}: TrainingViewProps) {
  const isDesktop = useIsDesktop();
  const { todayEquipment, setTodayEquipment, setOverride, getOverridesForTemplate } = useTodayEquipment();

  const [section, setSection] = useState<TrainingSidebarSection>('routines');
  const [mobileSubView, setMobileSubView] = useState<'list' | 'detail'>('detail');
  const [selectedTplId, setSelectedTplId] = useState<string>();
  const [hoveredTplId, setHoveredTplId] = useState<string | null>(null);
  const [selectedExId, setSelectedExId] = useState<string>();
  const [selectedNoteId, setSelectedNoteId] = useState<string>();
  const [editingNote, setEditingNote] = useState<TrainingWikiNote | 'new' | null>(null);
  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(null);
  const [finishedSession, setFinishedSession] = useState<WorkoutSession | null>(null);
  const [muscleSheet, setMuscleSheet] = useState<MuscleGroup | null>(null);
  const [desktopMuscle, setDesktopMuscle] = useState<MuscleGroup | null>(null);
  const [editingExercise, setEditingExercise] = useState<CalisthenicsExercise | 'new' | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | 'new' | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [timerSetupOpen, setTimerSetupOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<{ title: string; config: TimerPresetConfig; templateId?: string } | null>(null);
  const [aiSheet, setAiSheet] = useState<{ mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null>(null);
  const [prefill, setPrefill] = useState<{ links: TrainingMediaLink[]; title: string } | null>(null);

  const inFocus = Boolean(activeTemplate || finishedSession || activeTimer);
  useImmersiveMode(inFocus, 'training-focus');
  useEffect(() => {
    onFocusSessionChange?.(inFocus);
    return () => onFocusSessionChange?.(false);
  }, [inFocus, onFocusSessionChange]);

  useBackHandler(Boolean(activeTemplate), () => setActiveTemplate(null), 'training-active');
  useBackHandler(Boolean(finishedSession), () => setFinishedSession(null), 'training-summary');
  useBackHandler(!isDesktop && section !== 'routines' && !editingNote && mobileSubView === 'detail', () => setMobileSubView('list'), 'training-detail-back');
  useBackHandler(!isDesktop && section !== 'routines' && !editingNote && mobileSubView === 'list', () => setSection('routines'), 'training-list-back');

  const selectedTemplate = useMemo(
    () => store.templates.find((t) => t.id === selectedTplId) ?? store.nextSession.template ?? store.templates[0] ?? null,
    [store.templates, store.nextSession.template, selectedTplId],
  );
  const selectedExercise = useMemo(
    () => store.exercises.find((e) => e.id === selectedExId) ?? store.exercises[0] ?? null,
    [store.exercises, selectedExId],
  );
  const selectedNote = useMemo(
    () => store.wikiNotes.find((n) => n.id === selectedNoteId) ?? store.wikiNotes[0] ?? null,
    [store.wikiNotes, selectedNoteId],
  );
  const previewMuscles = useMemo<MuscleGroup[]>(() => {
    if (!hoveredTplId) return [];
    const tpl = store.templates.find((t) => t.id === hoveredTplId);
    return tpl ? getTemplatePrimaryMuscles(tpl, store.exercises) : [];
  }, [hoveredTplId, store.templates, store.exercises]);

  const currentOverrides = getOverridesForTemplate(selectedTemplate?.id);

  const quickCreateExercise = (name: string): CalisthenicsExercise => {
    const now = new Date().toISOString();
    const created: CalisthenicsExercise = {
      id: crypto.randomUUID(), name, pattern: 'other', mode: 'reps', equipment: 'none',
      primaryMuscles: [], secondaryMuscles: [], mediaLinks: [], createdAt: now, updatedAt: now, deletedAt: null,
    };
    store.saveExercise(created);
    return created;
  };

  const attachSharedLink = (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => {
    if (kind === 'exercise') {
      const ex = store.exercises.find((e) => e.id === id);
      if (ex) { store.saveExercise({ ...ex, mediaLinks: [...ex.mediaLinks, link] }); setSelectedExId(ex.id); setSection('exercises'); }
    } else if (kind === 'routine') {
      const tpl = store.templates.find((t) => t.id === id);
      if (tpl) { store.saveTemplate({ ...tpl, mediaLinks: [...tpl.mediaLinks, link] }); setSelectedTplId(tpl.id); setSection('routines'); }
    } else {
      const note = store.wikiNotes.find((n) => n.id === id);
      if (note) { store.saveWikiNote({ ...note, mediaLinks: [...note.mediaLinks, link] }); setSelectedNoteId(note.id); setEditingNote(null); setSection('notes'); }
    }
  };

  if (store.loadFailed) return <p role="alert" className="py-10 text-center text-sm text-[var(--ink-soft)]">No se pudieron cargar tus datos de entrenamiento.</p>;
  if (finishedSession) return (
    <WorkoutSummaryView session={finishedSession} muscleMap={store.muscleMap} bodyModel={store.settings.bodyModel} linkedHabitLabel={linkedHabit?.label} onSaveFeel={(feel, note) => store.saveSession({ ...finishedSession, bodyFeelAfter: feel, note })} onPlantHabitLeaf={linkedHabit?.onPlantLeaf} onDone={() => setFinishedSession(null)} />
  );
  if (activeTimer) {
    return (
      <WorkoutTimerView
        title={activeTimer.title}
        config={activeTimer.config}
        onExit={() => setActiveTimer(null)}
        onFinish={({ startedAt, finishedAt, roundsDone }) => {
          const exIds = activeTimer.config.roundExerciseIds.filter(Boolean);
          const dur = Math.max(1, activeTimer.config.workSeconds || activeTimer.config.amrapMinutes * 60);
          const entries = exIds.map((exerciseId) => ({
            exerciseId,
            sets: Array.from({ length: Math.max(1, roundsDone) }, () => ({ repsOrSec: dur, completed: true, effort: 'good' as const })),
          }));
          const session: WorkoutSession = { id: crypto.randomUUID(), templateId: activeTimer.templateId, templateName: activeTimer.title, startedAt, finishedAt, entries, updatedAt: finishedAt, deletedAt: null };
          store.saveSession(session);
          setActiveTimer(null);
          setFinishedSession(session);
        }}
      />
    );
  }
  if (activeTemplate) {
    return (
      <ActiveWorkoutView
        template={activeTemplate}
        exercises={store.exercises}
        sessions={store.sessions}
        onCancel={() => setActiveTemplate(null)}
        onComplete={(session) => { store.saveSession(session); setActiveTemplate(null); setFinishedSession(session); }}
      />
    );
  }
  return (
    <div className="training-scope w-full">
      <FocusWorkspaceLayout
        storageKey="training"
        panelLabel="Entreno"
        mobilePattern="title-switcher"
        mobileSheetTitle="Entreno"
        panel={({ closeMobile }) => (
          <TrainingSidebar
            section={section}
            onSectionChange={(next) => { setSection(next); setEditingNote(null); setHoveredTplId(null); }}
            templates={store.templates}
            selectedTemplateId={selectedTemplate?.id}
            nextTemplateId={store.nextSession.template?.id}
            schedulingMode={store.settings.schedulingMode}
            onSelectTemplate={(id) => { setHoveredTplId(null); setSelectedTplId(id); setSection('routines'); }}
            onHoverTemplate={setHoveredTplId}
            onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
            onModeChange={(mode) => store.updateSettings({ schedulingMode: mode })}
            exercises={store.exercises}
            selectedExerciseId={selectedExercise?.id}
            onSelectExercise={(id) => { setSelectedExId(id); setSection('exercises'); setMobileSubView('detail'); }}
            onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
            notes={store.wikiNotes}
            selectedNoteId={selectedNote?.id}
            onSelectNote={(id) => { setSelectedNoteId(id); setEditingNote(null); setSection('notes'); setMobileSubView('detail'); }}
            onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
            onOpenMobileSection={(next) => { setSection(next); setEditingNote(null); setMobileSubView('list'); }}
            onSimulateShare={onSimulateShare}
            closeMobile={closeMobile}
          />
        )}
      >
        {store.writeFailed && (
          <p role="alert" className="mb-3 text-xs text-[var(--tr-muscle-pain)]">No se pudo guardar el cambio de entrenamiento.</p>
        )}

        {section === 'routines' ? (
          <TrainingHomeSection
            store={store}
            selectedTemplate={selectedTemplate}
            previewMuscles={previewMuscles}
            todayEquipment={todayEquipment}
            todayOverrides={currentOverrides}
            desktopMuscle={desktopMuscle}
            onClearDesktopMuscle={() => setDesktopMuscle(null)}
            onOpenEquipment={() => setEquipmentOpen(true)}
            onOpenSwap={() => setSwapOpen(true)}
            onStartWorkout={(tpl) => {
              const adjusted = buildTodayAdjustedTemplate(tpl, currentOverrides);
              if (adjusted.executionStyle === 'circuit' && adjusted.exercises.length > 0) {
                setActiveTimer({ title: adjusted.name, templateId: adjusted.id, config: buildCircuitPresetFromTemplate(adjusted, store.exercises) });
              } else {
                setActiveTemplate(adjusted);
              }
            }}
            onEditTemplate={(tpl) => { setPrefill(null); setEditingTemplate(tpl); }}
            onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
            onSelectMuscle={(m) => (isDesktop ? setDesktopMuscle((prev) => (prev === m ? null : m)) : setMuscleSheet(m))}
            onSaveMuscleFeel={store.logMuscleFeel}
            onOpenAdaptAi={(tpl) => setAiSheet({ mode: 'adapt', tpl })}
            onOpenHistory={() => setHistoryOpen(true)}
            onOpenTimerSetup={() => setTimerSetupOpen(true)}
          />
        ) : !isDesktop && !editingNote && mobileSubView === 'list' ? (
          <TrainingMobileList
            kind={section === 'exercises' ? 'exercises' : 'notes'}
            exercises={store.exercises}
            notes={store.wikiNotes}
            onSelectExercise={(id) => { setSelectedExId(id); setMobileSubView('detail'); }}
            onSelectNote={(id) => { setSelectedNoteId(id); setMobileSubView('detail'); }}
            onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
            onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
            onBackToHome={() => setSection('routines')}
          />
        ) : section === 'exercises' ? (
          selectedExercise ? (
            <ExerciseDetailView
              exercise={selectedExercise}
              allExercises={store.exercises}
              bodyModel={store.settings.bodyModel}
              onBack={() => setMobileSubView('list')}
              onEdit={(ex) => { setPrefill(null); setEditingExercise(ex); }}
              onSelectExercise={(id) => setSelectedExId(id)}
            />
          ) : (
            <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Añade tu primer ejercicio desde el menú.</p>
          )
        ) : editingNote ? (
          <WikiWriteView
            initial={editingNote === 'new' ? null : editingNote}
            initialMediaLinks={editingNote === 'new' ? prefill?.links : undefined}
            onSave={(note) => { store.saveWikiNote(note); setSelectedNoteId(note.id); }}
            onDone={(savedId) => { if (savedId) setSelectedNoteId(savedId); setEditingNote(null); }}
          />
        ) : selectedNote ? (
          <WikiReadView
            note={selectedNote}
            onBack={() => setMobileSubView('list')}
            onEdit={() => setEditingNote(selectedNote)}
            onDelete={(id) => { store.deleteWikiNote(id); setSelectedNoteId(undefined); }}
            onAskAi={ai ? () => setAiSheet({ mode: 'wiki' }) : undefined}
          />
        ) : (
          <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Crea tu primer apunte desde el menú.</p>
        )}
      </FocusWorkspaceLayout>

      <TrainingOverlays
        store={store} ai={ai} muscleSheet={muscleSheet} setMuscleSheet={setMuscleSheet}
        historyOpen={historyOpen} setHistoryOpen={setHistoryOpen}
        timerSetupOpen={timerSetupOpen} setTimerSetupOpen={setTimerSetupOpen}
        equipmentOpen={equipmentOpen} setEquipmentOpen={setEquipmentOpen}
        todayEquipment={todayEquipment} onChangeTodayEquipment={setTodayEquipment}
        swapOpen={swapOpen} setSwapOpen={setSwapOpen}
        swapTemplate={selectedTemplate} swapOverrides={currentOverrides}
        onSelectSwapOverride={(idx, replacementId) => selectedTemplate && setOverride(selectedTemplate.id, idx, replacementId)}
        onStartTimer={(config, title) => setActiveTimer({ title: title || 'Timer', config })}
        editingExercise={editingExercise} setEditingExercise={setEditingExercise}
        editingTemplate={editingTemplate} setEditingTemplate={setEditingTemplate}
        incomingShare={incomingShare} onClearIncomingShare={onClearIncomingShare}
        aiSheet={aiSheet} setAiSheet={setAiSheet} prefill={prefill} setPrefill={setPrefill}
        setSection={setSection} setSelectedExId={setSelectedExId} setSelectedTplId={setSelectedTplId}
        setSelectedNoteId={setSelectedNoteId} setEditingNote={setEditingNote}
        quickCreateExercise={quickCreateExercise} attachSharedLink={attachSharedLink}
        onStartAdapted={(tpl) => setActiveTemplate(tpl)}
      />
    </div>
  );
}
