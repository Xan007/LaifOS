import { useEffect, useMemo, useState } from 'react';
import {
  buildCircuitPresetFromTemplate, buildMobilityPresetFromTemplate, buildTodayAdjustedTemplate,
  buildWarmupSequence, getTemplatePrimaryMuscles,
  type CalisthenicsExercise, type MuscleGroup, type TimerPresetConfig, type TrainingMediaLink,
  type TrainingWikiNote, type WorkoutKind, type WorkoutSession, type WorkoutTemplate,
} from '@laifos/core';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { useBackHandler } from '../../lib/navigation-history';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { ExerciseDetailView } from './ExerciseDetailView';
import { useTodayEquipment } from './hooks/useTodayEquipment';
import type { TrainingAiMode } from './TrainingAiSheet';
import type { DesktopMuscleSelection } from './MuscleFeelPopover';
import { TrainingHomeSection } from './TrainingHomeSection';
import { TrainingMobileList } from './TrainingMobileList';
import { TrainingOverlays } from './TrainingOverlays';
import { TrainingMobileSheet, useTrainingHeader } from './TrainingShellChrome';
import type { TrainingSidebarSection } from './TrainingSidebar';
import { buildTimerCompletionSession, computeSessionPrHighlights } from './trainingSessionHelpers';
import { WikiReadView } from './WikiReadView';
import { WikiWriteView } from './WikiWriteView';
import { WorkoutSummaryView, type SessionPrHighlight } from './WorkoutSummaryView';
import { WorkoutTimerView } from './WorkoutTimerView';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from './types';
import './training.css';

export interface TrainingViewProps {
  store: TrainingStore;
  ai?: TrainingAiContext;
  section?: TrainingSidebarSection;
  onSectionChange?: (next: TrainingSidebarSection) => void;
  linkedHabit?: { id: string; label: string; onPlantLeaf: () => void };
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  onFocusSessionChange?: (active: boolean) => void;
  onSimulateShare?: () => void;
}

interface ActiveTimerSession {
  title: string;
  config: TimerPresetConfig;
  templateId?: string;
  variant: 'timer' | 'warmup' | 'mobility';
  nextTemplate?: WorkoutTemplate;
}

export function TrainingView({
  store, ai, section: controlledSection, onSectionChange, linkedHabit,
  incomingShare, onClearIncomingShare, onFocusSessionChange, onSimulateShare,
}: TrainingViewProps) {
  const { isDesktop } = useWorkspaceShell();
  const { todayEquipment, setTodayEquipment, setOverride, getOverridesForTemplate } = useTodayEquipment();
  const [localSection, setLocalSection] = useState<TrainingSidebarSection>(controlledSection ?? 'routines');
  const section = controlledSection ?? localSection;
  const [desktopDetailOpen, setDesktopDetailOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSubView, setMobileSubView] = useState<'list' | 'detail'>('detail');
  const [selectedTplId, setSelectedTplId] = useState<string>();
  const [hoveredTplId, setHoveredTplId] = useState<string | null>(null);
  const [selectedExId, setSelectedExId] = useState<string>();
  const [selectedNoteId, setSelectedNoteId] = useState<string>();
  const [editingNote, setEditingNote] = useState<TrainingWikiNote | 'new' | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<{ template: WorkoutTemplate; warmedUp: boolean } | null>(null);
  const [finishedState, setFinishedState] = useState<{ session: WorkoutSession; prs: SessionPrHighlight[] } | null>(null);
  const [muscleSheet, setMuscleSheet] = useState<MuscleGroup | null>(null);
  const [desktopSelection, setDesktopSelection] = useState<DesktopMuscleSelection | null>(null);
  const [editingExercise, setEditingExercise] = useState<CalisthenicsExercise | 'new' | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | 'new' | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [timerSetupOpen, setTimerSetupOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerSession | null>(null);
  const [aiSheet, setAiSheet] = useState<{ mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null>(null);
  const [prefill, setPrefill] = useState<{ links: TrainingMediaLink[]; title: string } | null>(null);

  const setSection = (next: TrainingSidebarSection) => {
    setLocalSection(next); onSectionChange?.(next); setEditingNote(null); setHoveredTplId(null); setDesktopDetailOpen(false);
  };

  useEffect(() => {
    if (controlledSection) { setLocalSection(controlledSection); setDesktopDetailOpen(false); setEditingNote(null); }
  }, [controlledSection]);

  const inFocus = Boolean(activeWorkout || finishedState || activeTimer);
  useImmersiveMode(inFocus, 'training-focus');
  useEffect(() => { if (!isDesktop || section !== 'routines' || inFocus) setDesktopSelection(null); }, [inFocus, isDesktop, section]);
  useEffect(() => { onFocusSessionChange?.(inFocus); return () => onFocusSessionChange?.(false); }, [inFocus, onFocusSessionChange]);

  useBackHandler(Boolean(activeWorkout), () => setActiveWorkout(null), 'training-active');
  useBackHandler(Boolean(finishedState), () => setFinishedState(null), 'training-summary');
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
    return tpl && tpl.kind !== 'mobility' ? getTemplatePrimaryMuscles(tpl, store.exercises) : [];
  }, [hoveredTplId, store.templates, store.exercises]);
  const currentOverrides = getOverridesForTemplate(selectedTemplate?.id);

  useTrainingHeader({
    inFocus, section, setSection, store, selectedTemplate, selectedExercise, selectedNote,
    desktopDetailOpen, setDesktopDetailOpen, editingNote, setEditingNote,
    onSelectTemplate: setSelectedTplId,
    onNewTemplate: () => { setPrefill(null); setEditingTemplate('new'); },
    onNewExercise: () => { setPrefill(null); setEditingExercise('new'); },
    onNewNote: () => { setPrefill(null); setEditingNote('new'); },
  });

  const quickCreateExercise = (name: string, kind?: WorkoutKind): CalisthenicsExercise => {
    const now = new Date().toISOString();
    const isMob = kind === 'mobility';
    const created: CalisthenicsExercise = {
      id: crypto.randomUUID(), name, pattern: isMob ? 'mobility' : 'other', mode: isMob ? 'hold' : 'reps',
      equipment: 'none', primaryMuscles: [], secondaryMuscles: [], mediaLinks: [], createdAt: now, updatedAt: now, deletedAt: null,
    };
    store.saveExercise(created);
    return created;
  };
  const ensureExercises = (list: readonly CalisthenicsExercise[]) => {
    const existing = new Set(store.exercises.map((e) => e.id));
    for (const ex of list) if (!existing.has(ex.id)) store.saveExercise(ex);
  };
  const launchTemplate = (tpl: WorkoutTemplate, warmedUp = false) => {
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    if (adjusted.kind === 'mobility') setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'mobility', config: buildMobilityPresetFromTemplate(adjusted, store.exercises) });
    else if (adjusted.executionStyle === 'circuit' && adjusted.exercises.length > 0) setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'timer', config: buildCircuitPresetFromTemplate(adjusted, store.exercises) });
    else setActiveWorkout({ template: adjusted, warmedUp });
  };
  const startWarmup = (tpl: WorkoutTemplate) => {
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'warmup', config: buildWarmupSequence(adjusted, store.exercises).timerConfig, nextTemplate: adjusted });
  };

  const attachSharedLink = (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => {
    if (kind === 'exercise') {
      const ex = store.exercises.find((e) => e.id === id);
      if (ex) { store.saveExercise({ ...ex, mediaLinks: [...ex.mediaLinks, link] }); setSelectedExId(ex.id); setSection('exercises'); setDesktopDetailOpen(true); }
    } else if (kind === 'routine') {
      const tpl = store.templates.find((t) => t.id === id);
      if (tpl) { store.saveTemplate({ ...tpl, mediaLinks: [...tpl.mediaLinks, link] }); setSelectedTplId(tpl.id); setSection('routines'); }
    } else {
      const note = store.wikiNotes.find((n) => n.id === id);
      if (note) { store.saveWikiNote({ ...note, mediaLinks: [...note.mediaLinks, link] }); setSelectedNoteId(note.id); setEditingNote(null); setSection('notes'); setDesktopDetailOpen(true); }
    }
  };

  if (store.loadFailed) return <p role="alert" className="py-10 text-center text-sm text-[var(--ink-soft)]">No se pudieron cargar tus datos de entrenamiento.</p>;
  if (finishedState) return (
    <WorkoutSummaryView
      session={finishedState.session} muscleMap={store.muscleMap} bodyModel={store.settings.bodyModel}
      linkedHabitLabel={linkedHabit?.label} prHighlights={finishedState.prs}
      onSaveFeel={(feel, note) => store.saveSession({ ...finishedState.session, bodyFeelAfter: feel, note })}
      onPlantHabitLeaf={linkedHabit?.onPlantLeaf} onDone={() => setFinishedState(null)}
    />
  );
  if (activeTimer) return (
    <WorkoutTimerView
      title={activeTimer.title} config={activeTimer.config} variant={activeTimer.variant}
      skipToActionLabel={activeTimer.variant === 'warmup' ? 'Ir a la rutina' : undefined}
      onSkipToAction={activeTimer.variant === 'warmup' && activeTimer.nextTemplate ? () => { const next = activeTimer.nextTemplate!; setActiveTimer(null); launchTemplate(next, true); } : undefined}
      onExit={() => setActiveTimer(null)}
      onFinish={({ startedAt, finishedAt, roundsDone }) => {
        if (activeTimer.variant === 'warmup' && activeTimer.nextTemplate) {
          const next = activeTimer.nextTemplate; setActiveTimer(null); launchTemplate(next, true); return;
        }
        const session = buildTimerCompletionSession({
          title: activeTimer.title, templateId: activeTimer.templateId, config: activeTimer.config,
          variant: activeTimer.variant === 'mobility' ? 'mobility' : 'timer', startedAt, finishedAt, roundsDone,
        });
        store.saveSession(session); setActiveTimer(null); setFinishedState({ session, prs: [] });
      }}
    />
  );
  if (activeWorkout) return (
    <ActiveWorkoutView
      template={activeWorkout.template} exercises={store.exercises} sessions={store.sessions} warmedUp={activeWorkout.warmedUp}
      onCancel={() => setActiveWorkout(null)}
      onComplete={(session) => {
        const prs = computeSessionPrHighlights(session, store.exercises, store.sessions);
        store.saveSession(session); setActiveWorkout(null); setFinishedState({ session, prs });
      }}
    />
  );

  const showList = section !== 'routines' && !editingNote && (isDesktop ? !desktopDetailOpen : mobileSubView === 'list');

  return (
    <div className="training-scope mx-auto w-full max-w-3xl">
      {store.writeFailed && <p role="alert" className="mb-3 text-xs text-[var(--tr-muscle-pain)]">No se pudo guardar el cambio de entrenamiento.</p>}
      {section === 'routines' ? (
        <TrainingHomeSection
          store={store} selectedTemplate={selectedTemplate} previewMuscles={previewMuscles}
          todayEquipment={todayEquipment} todayOverrides={currentOverrides}
          desktopSelection={desktopSelection} onClearDesktopMuscle={() => setDesktopSelection(null)}
          onOpenEquipment={() => setEquipmentOpen(true)} onOpenSwap={() => setSwapOpen(true)}
          onSelectTemplate={(id) => { setHoveredTplId(null); setSelectedTplId(id); }}
          onHoverTemplate={setHoveredTplId} onOpenMobileSheet={() => setMobileSheetOpen(true)}
          onStartWorkout={(tpl) => launchTemplate(tpl, false)} onStartWarmup={startWarmup}
          onEditTemplate={(tpl) => { setPrefill(null); setEditingTemplate(tpl); }}
          onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
          onSelectMuscle={(m, anchor) => {
            if (!isDesktop) { setMuscleSheet(m); return; }
            setDesktopSelection((prev) => prev?.muscle === m ? null : { muscle: m, x: anchor?.x ?? Math.round(window.innerWidth / 2), y: anchor?.y ?? Math.round(window.innerHeight / 2) });
          }}
          onSaveMuscleFeel={store.logMuscleFeel} onOpenAdaptAi={(tpl) => setAiSheet({ mode: 'adapt', tpl })}
          onOpenHistory={() => setHistoryOpen(true)} onOpenTimerSetup={() => setTimerSetupOpen(true)}
        />
      ) : showList ? (
        <TrainingMobileList
          kind={section === 'exercises' ? 'exercises' : 'notes'} desktop={isDesktop}
          exercises={store.exercises} notes={store.wikiNotes}
          onSelectExercise={(id) => { setSelectedExId(id); setMobileSubView('detail'); setDesktopDetailOpen(true); }}
          onSelectNote={(id) => { setSelectedNoteId(id); setMobileSubView('detail'); setDesktopDetailOpen(true); }}
          onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
          onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
          onBackToHome={() => setSection('routines')}
        />
      ) : section === 'exercises' ? (
        selectedExercise ? (
          <ExerciseDetailView
            exercise={selectedExercise} allExercises={store.exercises} sessions={store.sessions} bodyModel={store.settings.bodyModel}
            onBack={() => { setMobileSubView('list'); setDesktopDetailOpen(false); }}
            onEdit={(ex) => { setPrefill(null); setEditingExercise(ex); }}
            onSelectExercise={(id) => setSelectedExId(id)}
          />
        ) : <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Añade tu primer ejercicio para empezar.</p>
      ) : editingNote ? (
        <WikiWriteView
          initial={editingNote === 'new' ? null : editingNote}
          initialMediaLinks={editingNote === 'new' ? prefill?.links : undefined}
          onSave={(note) => { store.saveWikiNote(note); setSelectedNoteId(note.id); }}
          onDone={(savedId) => { if (savedId) { setSelectedNoteId(savedId); setDesktopDetailOpen(true); } setEditingNote(null); }}
        />
      ) : selectedNote ? (
        <WikiReadView
          note={selectedNote} onBack={() => { setMobileSubView('list'); setDesktopDetailOpen(false); }}
          onEdit={() => setEditingNote(selectedNote)}
          onDelete={(id) => { store.deleteWikiNote(id); setSelectedNoteId(undefined); setDesktopDetailOpen(false); }}
          onAskAi={ai ? () => setAiSheet({ mode: 'wiki' }) : undefined}
        />
      ) : <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Crea tu primer apunte para empezar.</p>}

      {!isDesktop && (
        <TrainingMobileSheet
          open={mobileSheetOpen} onClose={() => setMobileSheetOpen(false)}
          section={section} onSectionChange={setSection} store={store}
          selectedTemplateId={selectedTemplate?.id} selectedExerciseId={selectedExercise?.id} selectedNoteId={selectedNote?.id}
          onSelectTemplate={(id) => { setHoveredTplId(null); setSelectedTplId(id); setSection('routines'); }}
          onHoverTemplate={setHoveredTplId}
          onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
          onSelectExercise={(id) => { setSelectedExId(id); setSection('exercises'); setMobileSubView('detail'); }}
          onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
          onSelectNote={(id) => { setSelectedNoteId(id); setEditingNote(null); setSection('notes'); setMobileSubView('detail'); }}
          onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
          onOpenMobileSection={(next) => { setSection(next); setMobileSubView('list'); }}
          onSimulateShare={onSimulateShare}
        />
      )}

      <TrainingOverlays
        store={store} ai={ai} muscleSheet={muscleSheet} setMuscleSheet={setMuscleSheet}
        historyOpen={historyOpen} setHistoryOpen={setHistoryOpen}
        timerSetupOpen={timerSetupOpen} setTimerSetupOpen={setTimerSetupOpen}
        equipmentOpen={equipmentOpen} setEquipmentOpen={setEquipmentOpen}
        todayEquipment={todayEquipment} onChangeTodayEquipment={setTodayEquipment}
        swapOpen={swapOpen} setSwapOpen={setSwapOpen} swapTemplate={selectedTemplate} swapOverrides={currentOverrides}
        onSelectSwapOverride={(idx, replacementId) => selectedTemplate && setOverride(selectedTemplate.id, idx, replacementId)}
        onStartTimer={(config, title) => setActiveTimer({ title: title || 'Timer', config, variant: 'timer' })}
        editingExercise={editingExercise} setEditingExercise={setEditingExercise}
        editingTemplate={editingTemplate} setEditingTemplate={setEditingTemplate}
        incomingShare={incomingShare} onClearIncomingShare={onClearIncomingShare}
        aiSheet={aiSheet} setAiSheet={setAiSheet} prefill={prefill} setPrefill={setPrefill}
        setSection={setSection} setSelectedExId={setSelectedExId} setSelectedTplId={setSelectedTplId}
        setSelectedNoteId={setSelectedNoteId} setEditingNote={setEditingNote}
        quickCreateExercise={quickCreateExercise} ensureExercises={ensureExercises}
        attachSharedLink={attachSharedLink} onStartAdapted={(tpl) => setActiveWorkout({ template: tpl, warmedUp: false })}
      />
    </div>
  );
}
