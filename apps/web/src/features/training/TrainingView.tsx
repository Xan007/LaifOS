import { Skeleton } from '../../components/ui/Skeleton';
import { recent, remember } from '../../lib/recentActivity';
import { WorkoutCheck } from './WorkoutCheck';
import { Activity, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  buildFreeSessionTemplate, buildMobilityPresetFromTemplate,
  buildShortSessionTemplate, buildTodayAdjustedTemplate,
  createDailyWellbeing, createMobilityPresetData, resolveTodayWellbeing,
  resolveWarmupForRoutine,
  type CalisthenicsExercise, type MuscleGroup,
  type TrainingMediaLink, type TrainingWikiNote, type WorkoutKind, type WorkoutSession, type WorkoutTemplate,
} from '@laifos/core';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { useBackHandler } from '../../lib/navigation-history';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { TrainingResumeList } from './TrainingResumeList';
import { consumeRecoveredWorkoutSession } from './hooks/usePendingWorkoutRecovery';
import { useTodayEquipment } from './hooks/useTodayEquipment';
import type { TrainingAiMode } from './TrainingAiSheet';
import type { ConfirmDeleteSpec } from './TrainingConfirmDeleteSheet';
import type { DesktopMuscleSelection } from './MuscleFeelPopover';
import { buildQuickExercise, computeSessionPrHighlights, readWarmupChecked, WARMUP_KEY } from './trainingSessionHelpers';
import { TrainingFocusSurface, type ActiveTimerSession, type ActiveWorkoutState, type FinishedWorkoutState } from './TrainingFocusSurface';
import { collectTemplateMuscles, type RoutineMuscleHighlight } from './muscleMapHelpers';
import { TrainingHomeSection } from './TrainingHomeSection';
import { TrainingMobileList } from './TrainingMobileList';
import { TrainingSectionNav } from './TrainingSectionNav';
import { TrainingMobileSheet, useTrainingHeader } from './TrainingShellChrome';
import type { TrainingSidebarSection } from './TrainingSidebar';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from './types';
import './training.css';

const ExerciseDetailView = lazy(() => import('./ExerciseDetailView').then((m) => ({ default: m.ExerciseDetailView })));
const TrainingOverlays = lazy(() => import('./TrainingOverlays').then((m) => ({ default: m.TrainingOverlays })));
const WikiReadView = lazy(() => import('./WikiReadView').then((m) => ({ default: m.WikiReadView })));
const WikiWriteView = lazy(() => import('./WikiWriteView').then((m) => ({ default: m.WikiWriteView })));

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

export function TrainingView({
  store, ai, section: controlledSection, onSectionChange, linkedHabit,
  incomingShare, onClearIncomingShare, onFocusSessionChange, onSimulateShare,
}: TrainingViewProps) {
  const { isDesktop } = useWorkspaceShell();
  const { todayEquipment, setTodayEquipment, setOverride, getOverridesForTemplate } = useTodayEquipment();
  const [localSection, setLocalSection] = useState<TrainingSidebarSection>(controlledSection ?? 'routines');
  const section = controlledSection ?? localSection;
  const [fromRoutine, setFromRoutine] = useState(false);
  const [desktopDetailOpen, setDesktopDetailOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSubView, setMobileSubView] = useState<'list' | 'detail'>('list');
  const [selectedTplId, setSelectedTplId] = useState(() => recent('routine'));
  useEffect(() => {
    if (selectedTplId && section === 'routines') void remember('routine', selectedTplId);
  }, [selectedTplId, section]);
  const [hoveredTplId, setHoveredTplId] = useState<string | null>(null);
  const [hoveredEx, setHoveredEx] = useState<CalisthenicsExercise | null>(null);
  const [selectedExId, setSelectedExId] = useState<string>();
  const [selectedNoteId, setSelectedNoteId] = useState<string>();
  const [editingNote, setEditingNote] = useState<TrainingWikiNote | 'new' | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(null);
  const [finishedState, setFinishedState] = useState<FinishedWorkoutState | null>(() => {
    const recovered = consumeRecoveredWorkoutSession();
    return recovered ? { session: recovered, prs: [], suggestions: [] } : null;
  });
  const [muscleSheet, setMuscleSheet] = useState<MuscleGroup | null>(null);
  const [desktopSelection, setDesktopSelection] = useState<DesktopMuscleSelection | null>(null);
  const [editingExercise, setEditingExercise] = useState<CalisthenicsExercise | 'new' | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | 'new' | null>(null);
  const [warmupEditorOpen, setWarmupEditorOpen] = useState(false);
  const [confirmDeleteSpec, setConfirmDeleteSpec] = useState<ConfirmDeleteSpec | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [quickSessionOpen, setQuickSessionOpen] = useState(false);
  const [timerSetupOpen, setTimerSetupOpen] = useState(false);
  const [openGuide, setOpenGuide] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [gentleOpen, setGentleOpen] = useState(false);
  const [warmupChecked, setWarmupChecked] = useState<boolean>(readWarmupChecked);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerSession | null>(null);
  const [aiSheet, setAiSheet] = useState<{ mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null>(null);
  const [prefill, setPrefill] = useState<{ links: TrainingMediaLink[]; title: string } | null>(null);

  const toggleWarmupChecked = () => setWarmupChecked((prev) => {
    const next = !prev;
    try { window.localStorage.setItem(WARMUP_KEY, next ? '1' : '0'); } catch { /* ignore */ }
    return next;
  });

  const setSection = (next: TrainingSidebarSection) => {
    setFromRoutine(false); setMobileSubView('list'); setLocalSection(next); onSectionChange?.(next); setEditingNote(null); setHoveredTplId(null); setHoveredEx(null); setDesktopDetailOpen(false);
    if (next !== 'notes') setOpenGuide(false);
  };
  const handleOpenGuide = () => {
    setOpenGuide(true); setLocalSection('notes'); onSectionChange?.('notes'); setEditingNote(null); setDesktopDetailOpen(false); setMobileSubView('list');
  };
  useEffect(() => {
    if (controlledSection && controlledSection !== localSection) { setFromRoutine(false); setMobileSubView('list'); setOpenGuide(false); setLocalSection(controlledSection); setDesktopDetailOpen(false); setEditingNote(null); }
  }, [controlledSection, localSection]);

  const inFocus = Boolean(activeWorkout || finishedState || activeTimer);
  useImmersiveMode(inFocus, 'training-focus');
  useEffect(() => {
    if (section !== 'routines' || inFocus) return;
    const timer = window.setTimeout(() => void import('./ActiveWorkoutView').catch(() => undefined), 350);
    return () => window.clearTimeout(timer);
  }, [section, inFocus]);
  useEffect(() => { if (!isDesktop || section !== 'routines' || inFocus) setDesktopSelection(null); }, [inFocus, isDesktop, section]);
  useEffect(() => { onFocusSessionChange?.(inFocus); return () => onFocusSessionChange?.(false); }, [inFocus, onFocusSessionChange]);
  const backFromExercise = () => {
    if (fromRoutine) setSection('routines');
    else { setMobileSubView('list'); setDesktopDetailOpen(false); }
  };
  useBackHandler(Boolean(finishedState), () => setFinishedState(null), 'training-summary');
  useBackHandler(!inFocus && !isDesktop && section !== 'routines' && !editingNote && mobileSubView === 'detail', () => section === 'exercises' ? backFromExercise() : setMobileSubView('list'), 'training-detail-back');
  useBackHandler(!inFocus && !isDesktop && section !== 'routines' && !editingNote && mobileSubView === 'list', () => setSection('routines'), 'training-list-back');

  const todayWellbeing = resolveTodayWellbeing(store.settings);
  const selectedTemplate = useMemo(() => store.templates.find((t) => t.id === selectedTplId) ?? store.nextSession.template ?? store.templates[0] ?? null, [store.templates, store.nextSession.template, selectedTplId]);
  const selectedExercise = useMemo(() => store.exercises.find((e) => e.id === selectedExId) ?? store.exercises[0] ?? null, [store.exercises, selectedExId]);
  const selectedNote = useMemo(() => store.wikiNotes.find((n) => n.id === selectedNoteId) ?? store.wikiNotes[0] ?? null, [store.wikiNotes, selectedNoteId]);
  const currentOverrides = getOverridesForTemplate(selectedTemplate?.id);
  const routineMuscles = useMemo<RoutineMuscleHighlight>(() => {
    const activeTpl = hoveredTplId ? (store.templates.find((t) => t.id === hoveredTplId) ?? selectedTemplate) : selectedTemplate;
    return collectTemplateMuscles(activeTpl, store.exercises, getOverridesForTemplate(activeTpl?.id));
  }, [hoveredTplId, selectedTemplate, store.templates, store.exercises, getOverridesForTemplate]);
  const focusedMuscles = useMemo<RoutineMuscleHighlight | null>(
    () => (hoveredEx ? { primary: hoveredEx.primaryMuscles, secondary: hoveredEx.secondaryMuscles } : null),
    [hoveredEx],
  );

  useTrainingHeader({
    inFocus, section, setSection, store, selectedExercise, selectedNote,
    fromRoutine, desktopDetailOpen, setDesktopDetailOpen, editingNote, setEditingNote,
    onNewTemplate: () => { setPrefill(null); setEditingTemplate('new'); },
    onNewExercise: () => { setPrefill(null); setEditingExercise('new'); },
    onNewNote: () => { setPrefill(null); setEditingNote('new'); },
    onOpenTimerSetup: () => setTimerSetupOpen(true),
  });

  const quickCreateExercise = (name: string, kind?: WorkoutKind) => {
    const created = buildQuickExercise(name, kind);
    store.saveExercise(created); return created;
  };
  const ensureExercises = (list: readonly CalisthenicsExercise[]) => {
    const existing = new Set(store.exercises.map((e) => e.id));
    for (const ex of list) if (!existing.has(ex.id)) store.saveExercise(ex);
  };
  const launchTemplate = (tpl: WorkoutTemplate, warmedUp = false) => {
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    if (adjusted.kind === 'mobility') setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'mobility', config: buildMobilityPresetFromTemplate(adjusted, store.exercises) });
    else setActiveWorkout({ template: adjusted, warmedUp });
  };
  const [check, setCheck] = useState<WorkoutTemplate | null>(null);
  const handlePrimaryStart = (tpl: WorkoutTemplate, adapt = false) => {
    setSelectedTplId(tpl.id);
    if (tpl.kind === 'mobility') { unlockWorkoutAudio(); launchTemplate(tpl); return; }
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    if (adapt) setCheck(adjusted); else startChecked(adjusted);
  };
  const startChecked = (adjusted: WorkoutTemplate) => {
    setCheck(null);
    unlockWorkoutAudio();
    if (warmupChecked) {
      const warmup = resolveWarmupForRoutine(adjusted, store.settings, store.exercises);
      setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'warmup', config: warmup.timerConfig, nextTemplate: adjusted });
      return;
    }
    setActiveWorkout({ template: adjusted, warmedUp: false });
  };
  const startMobilityQuick = () => {
    unlockWorkoutAudio();
    const existing = store.templates.find((t) => t.kind === 'mobility');
    if (existing) { launchTemplate(existing, false); return; }
    const preset = createMobilityPresetData('mob-upper-6', new Date().toISOString(), store.templates.length);
    setActiveTimer({ title: preset.template.name, templateId: preset.template.id, variant: 'mobility', config: buildMobilityPresetFromTemplate(preset.template, preset.exercises) });
  };
  const startLightSession = () => {
    unlockWorkoutAudio();
    store.updateSettings({ dailyWellbeing: createDailyWellbeing('light') });
    const base = selectedTemplate && selectedTemplate.kind !== 'mobility' ? selectedTemplate : store.templates.find((t) => t.kind !== 'mobility');
    if (!base) { setActiveWorkout({ template: buildFreeSessionTemplate(), warmedUp: false }); return; }
    setActiveWorkout({ template: buildShortSessionTemplate(buildTodayAdjustedTemplate(base, getOverridesForTemplate(base.id)), store.exercises), warmedUp: false });
  };
  const attachSharedLink = (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => {
    if (kind === 'exercise') { const ex = store.exercises.find((e) => e.id === id); if (ex) { store.saveExercise({ ...ex, mediaLinks: [...ex.mediaLinks, link] }); setSelectedExId(ex.id); setSection('exercises'); setDesktopDetailOpen(true); } }
    else if (kind === 'routine') { const tpl = store.templates.find((t) => t.id === id); if (tpl) { store.saveTemplate({ ...tpl, mediaLinks: [...tpl.mediaLinks, link] }); setSelectedTplId(tpl.id); setSection('routines'); } }
    else { const note = store.wikiNotes.find((n) => n.id === id); if (note) { store.saveWikiNote({ ...note, mediaLinks: [...note.mediaLinks, link] }); setSelectedNoteId(note.id); setEditingNote(null); setSection('notes'); setDesktopDetailOpen(true); } }
  };

  const showList = section !== 'routines' && !editingNote && (isDesktop ? !desktopDetailOpen : mobileSubView === 'list');
  if (store.loadFailed) return <p role="alert" className="py-10 text-center text-sm text-[var(--ink-soft)]">No se pudieron cargar tus datos de entrenamiento.</p>;
  if (inFocus) {
    return (
      <TrainingFocusSurface
        store={store} linkedHabit={linkedHabit}
        activeWorkout={activeWorkout} activeTimer={activeTimer} finishedState={finishedState}
        onClearWorkout={() => setActiveWorkout(null)} onClearTimer={() => setActiveTimer(null)} onClearFinished={() => setFinishedState(null)}
        onLaunchTemplate={(template, warmedUp) => setActiveWorkout({ template, warmedUp })} onFinishSession={setFinishedState} onQuickCreateExercise={quickCreateExercise}
      />
    );
  }

  const handleSaveQuickSession = (session: WorkoutSession) => {
    const prs = computeSessionPrHighlights(session, store.exercises, store.sessions);
    store.saveSession(session);
    setQuickSessionOpen(false);
    setFinishedState({ session, prs, suggestions: [] });
  };
  const hasAnyOverlay = Boolean(
    muscleSheet || historyOpen || quickSessionOpen || warmupEditorOpen || confirmDeleteSpec || timerSetupOpen ||
    equipmentOpen || swapOpen || gentleOpen || editingExercise || editingTemplate || incomingShare || aiSheet,
  );
  const showSectionNav = !editingNote && (isDesktop || section === 'routines' || mobileSubView === 'list');
  return (
    <div className="training-scope mx-auto w-full max-w-5xl">
      {showSectionNav && (
        <TrainingSectionNav
          section={section}
          onSelect={setSection}
          onOpenTimerSetup={() => setTimerSetupOpen(true)}
          onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
          onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
          onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
        />
      )}
      {!editingNote && <TrainingResumeList workout={setActiveWorkout} timer={setActiveTimer} confirm={setConfirmDeleteSpec} />}
      {check && <WorkoutCheck template={check} exercises={store.exercises} equipment={todayEquipment}
        close={() => setCheck(null)} start={startChecked} />}
      {store.writeFailed && <p role="alert" className="mb-3 text-xs text-[var(--tr-muscle-pain)]">No se pudo guardar el cambio de entrenamiento.</p>}
      {section === 'routines' ? (
        <TrainingHomeSection
          store={store} selectedTemplate={selectedTemplate}
          routineMuscles={routineMuscles} focusedMuscles={focusedMuscles}
          todayWellbeing={todayWellbeing} todayEquipment={todayEquipment} todayOverrides={currentOverrides}
          warmupChecked={warmupChecked} onToggleWarmup={toggleWarmupChecked} onOpenWarmup={() => setWarmupEditorOpen(true)}
          onClearTodayEquipment={() => setTodayEquipment(null)}
          desktopSelection={desktopSelection} onClearDesktopMuscle={() => setDesktopSelection(null)}
          onOpenEquipment={() => setEquipmentOpen(true)} onOpenSwap={() => setSwapOpen(true)}
          onSelectTemplate={(id) => { setHoveredTplId(null); setHoveredEx(null); setSelectedTplId(id); }}
          onHoverTemplate={setHoveredTplId} onHoverExercise={setHoveredEx}
          onSelectExercise={(id) => { setSelectedExId(id); setSection('exercises'); setFromRoutine(true); setDesktopDetailOpen(true); setMobileSubView('detail'); }}
          onOpenMobileSheet={() => setMobileSheetOpen(true)} onStartWorkout={handlePrimaryStart}
          onOpenGentleDay={() => setGentleOpen(true)} onStartMobilityQuick={startMobilityQuick}
          onClearRestDay={() => store.updateSettings({ dailyWellbeing: createDailyWellbeing('normal') })}
          onEditTemplate={(tpl) => { setPrefill(null); setEditingTemplate(tpl); }}
          onRequestDeleteTemplate={(tpl) => setConfirmDeleteSpec({
            title: '¿Borrar esta rutina?', description: `Se eliminará "${tpl.name}". Tu historial de sesiones guardadas se mantiene intacto.`,
            confirmLabel: 'Borrar rutina', onConfirm: () => { store.deleteTemplate(tpl.id); void remember('routine'); setSelectedTplId(undefined); },
          })}
          onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }}
          onSelectMuscle={(m, anchor) => {
            if (!isDesktop) { setMuscleSheet(m); return; }
            setDesktopSelection((prev) => prev?.muscle === m ? null : { muscle: m, x: anchor?.x ?? Math.round(window.innerWidth / 2), y: anchor?.y ?? Math.round(window.innerHeight / 2) });
          }}
          onSaveMuscleFeel={store.logMuscleFeel}
          onOpenHistory={() => setHistoryOpen(true)} onOpenTimerSetup={() => setTimerSetupOpen(true)}
          onOpenQuickSession={() => setQuickSessionOpen(true)}
          onOpenGuide={handleOpenGuide}
        />
      ) : (showList || (section === 'exercises' && !fromRoutine)) && (
        <Activity mode={showList ? 'visible' : 'hidden'}>
          <TrainingMobileList
            saveExercise={store.saveExercise} bodyModel={store.settings.bodyModel} ai={ai} openGuide={openGuide}
            kind={section === 'exercises' ? 'exercises' : 'notes'} desktop={isDesktop} embedded exercises={store.exercises} notes={store.wikiNotes}
            onSelectExercise={(id) => { setFromRoutine(false); setSelectedExId(id); setMobileSubView('detail'); setDesktopDetailOpen(true); }}
            onSelectNote={(id) => { setSelectedNoteId(id); setMobileSubView('detail'); setDesktopDetailOpen(true); }}
            onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }}
            onNewNote={() => { setPrefill(null); setEditingNote('new'); }}
            onBackToHome={() => setSection('routines')}
          />
        </Activity>
      )}
      {section !== 'routines' && !showList && (
        <Suspense fallback={<Skeleton kind="training" />}>
          {section === 'exercises' ? (
            selectedExercise ? (
              <ExerciseDetailView backLabel={fromRoutine ? 'Rutina' : 'Ejercicios'} exercise={selectedExercise} allExercises={store.exercises} sessions={store.sessions} bodyModel={store.settings.bodyModel} onBack={backFromExercise} onEdit={(ex) => { setPrefill(null); setEditingExercise(ex); }} onDelete={(id) => { store.deleteExercise(id); setSelectedExId(undefined); }} onQuickAdd={store.saveExercise} onSelectExercise={(id) => setSelectedExId(id)} />
            ) : <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Añade tu primer ejercicio para empezar.</p>
          ) : editingNote ? (
            <WikiWriteView initial={editingNote === 'new' ? null : editingNote} initialMediaLinks={editingNote === 'new' ? prefill?.links : undefined} onSave={(note) => { store.saveWikiNote(note); setSelectedNoteId(note.id); }} onDone={(savedId) => { if (savedId) { setSelectedNoteId(savedId); setDesktopDetailOpen(true); } setEditingNote(null); }} />
          ) : selectedNote ? (
            <WikiReadView note={selectedNote} onBack={() => { setMobileSubView('list'); setDesktopDetailOpen(false); }} onEdit={() => setEditingNote(selectedNote)} onDelete={(id) => { store.deleteWikiNote(id); setSelectedNoteId(undefined); setDesktopDetailOpen(false); }} onAskAi={ai ? () => setAiSheet({ mode: 'wiki' }) : undefined} />
          ) : <p className="py-12 text-center text-sm text-[var(--ink-faint)]">Crea tu primer apunte para empezar.</p>}
        </Suspense>
      )}
      {!isDesktop && (
        <TrainingMobileSheet open={mobileSheetOpen} onClose={() => setMobileSheetOpen(false)} section={section} onSectionChange={setSection} store={store} selectedTemplateId={selectedTemplate?.id} selectedExerciseId={selectedExercise?.id} selectedNoteId={selectedNote?.id} onSelectTemplate={(id) => { setHoveredTplId(null); setSelectedTplId(id); setSection('routines'); }} onHoverTemplate={setHoveredTplId} onNewTemplate={() => { setPrefill(null); setEditingTemplate('new'); }} onSelectExercise={(id) => { setSelectedExId(id); setSection('exercises'); setMobileSubView('detail'); }} onNewExercise={() => { setPrefill(null); setEditingExercise('new'); }} onSelectNote={(id) => { setSelectedNoteId(id); setEditingNote(null); setSection('notes'); setMobileSubView('detail'); }} onNewNote={() => { setPrefill(null); setEditingNote('new'); }} onOpenMobileSection={(next) => { setSection(next); setMobileSubView('list'); }} onOpenTimerSetup={() => setTimerSetupOpen(true)} onSimulateShare={onSimulateShare} />
      )}
      {hasAnyOverlay && (
        <Suspense fallback={<Skeleton kind="training" />}>
          <TrainingOverlays
            store={store} ai={ai} muscleSheet={muscleSheet} setMuscleSheet={setMuscleSheet}
            historyOpen={historyOpen} setHistoryOpen={setHistoryOpen}
            quickSessionOpen={quickSessionOpen} setQuickSessionOpen={setQuickSessionOpen} onSaveQuickSession={handleSaveQuickSession}
            timerSetupOpen={timerSetupOpen} setTimerSetupOpen={setTimerSetupOpen}
            equipmentOpen={equipmentOpen} setEquipmentOpen={setEquipmentOpen} todayEquipment={todayEquipment} onChangeTodayEquipment={setTodayEquipment}
            swapOpen={swapOpen} setSwapOpen={setSwapOpen} swapTemplate={selectedTemplate} swapOverrides={currentOverrides}
            onSelectSwapOverride={(idx, replacementId) => selectedTemplate && setOverride(selectedTemplate.id, idx, replacementId)}
            gentleOpen={gentleOpen} setGentleOpen={setGentleOpen} onLightSession={startLightSession} onMobilityQuick={startMobilityQuick}
            onRestDay={() => store.updateSettings({ dailyWellbeing: createDailyWellbeing('rest') })}
            onStartTimer={(config, title) => { unlockWorkoutAudio(); const preset = { title: title || 'Timer', config }; void remember('preset', preset); setActiveTimer({ ...preset, variant: 'timer' }); }}
            editingExercise={editingExercise} setEditingExercise={setEditingExercise} editingTemplate={editingTemplate} setEditingTemplate={setEditingTemplate}
            warmupEditorOpen={warmupEditorOpen} setWarmupEditorOpen={setWarmupEditorOpen} warmupTemplate={selectedTemplate}
            confirmDeleteSpec={confirmDeleteSpec} setConfirmDeleteSpec={setConfirmDeleteSpec}
            incomingShare={incomingShare} onClearIncomingShare={onClearIncomingShare} aiSheet={aiSheet} setAiSheet={setAiSheet} prefill={prefill} setPrefill={setPrefill}
            setSection={setSection} setSelectedExId={setSelectedExId} setSelectedTplId={setSelectedTplId} setSelectedNoteId={setSelectedNoteId} setEditingNote={setEditingNote}
            quickCreateExercise={quickCreateExercise} ensureExercises={ensureExercises} attachSharedLink={attachSharedLink}
            onStartAdapted={(tpl) => setActiveWorkout({ template: tpl, warmedUp: false })}
          />
        </Suspense>
      )}
    </div>
  );
}
