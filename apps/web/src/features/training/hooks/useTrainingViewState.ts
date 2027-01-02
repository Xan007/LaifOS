import { useEffect, useMemo, useState } from 'react';
import {
  buildFreeSessionTemplate,
  buildMobilityPresetFromTemplate,
  buildShortSessionTemplate,
  buildTodayAdjustedTemplate,
  createDailyWellbeing,
  createMobilityPresetData,
  resolveTodayWellbeing,
  resolveWarmupForRoutine,
  type CalisthenicsExercise,
  type MuscleGroup,
  type TrainingMediaLink,
  type TrainingWikiNote,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { useImmersiveMode } from '../../../lib/immersive-mode';
import { useBackHandler } from '../../../lib/navigation-history';
import { recent, remember } from '../../../lib/recentActivity';
import { unlockWorkoutAudio } from '../../../lib/voice-engine/pcm-player';
import { collectTemplateMuscles, type RoutineMuscleHighlight } from '../muscleMapHelpers';
import type { DesktopMuscleSelection } from '../MuscleFeelPopover';
import type { TrainingAiMode } from '../TrainingAiSheet';
import type { ConfirmDeleteSpec } from '../TrainingConfirmDeleteSheet';
import type { ActiveTimerSession, ActiveWorkoutState, FinishedWorkoutState } from '../TrainingFocusSurface';
import type { TrainingSidebarSection } from '../TrainingSidebar';
import { buildQuickExercise, computeSessionPrHighlights, readWarmupChecked, WARMUP_KEY } from '../trainingSessionHelpers';
import type { LinkedTrainingHabitBridge, TrainingStore } from '../types';
import { consumeRecoveredWorkoutSession } from './usePendingWorkoutRecovery';
import { useTodayEquipment } from './useTodayEquipment';

export function useTrainingViewState({
  store, isDesktop, controlledSection, onSectionChange, linkedHabit, onFocusSessionChange,
}: {
  store: TrainingStore;
  isDesktop: boolean;
  controlledSection?: TrainingSidebarSection;
  onSectionChange?: (next: TrainingSidebarSection) => void;
  linkedHabit?: LinkedTrainingHabitBridge;
  onFocusSessionChange?: (active: boolean) => void;
}) {
  const { todayEquipment, setTodayEquipment, setOverride, getOverridesForTemplate } = useTodayEquipment();
  const [localSection, setLocalSection] = useState<TrainingSidebarSection>(controlledSection ?? 'routines');
  const section = controlledSection ?? localSection;
  const [fromRoutine, setFromRoutine] = useState(false);
  const [desktopDetailOpen, setDesktopDetailOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSubView, setMobileSubView] = useState<'list' | 'detail'>('list');
  const [selectedTplId, setSelectedTplId] = useState(() => recent('routine'));
  useEffect(() => { if (selectedTplId && section === 'routines') void remember('routine', selectedTplId); }, [selectedTplId, section]);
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
  const [check, setCheck] = useState<WorkoutTemplate | null>(null);

  const toggleWarmupChecked = () => setWarmupChecked((prev) => {
    const next = !prev;
    try { window.localStorage.setItem(WARMUP_KEY, next ? '1' : '0'); } catch { /* ignore */ }
    return next;
  });

  const setSection = (next: TrainingSidebarSection) => {
    setFromRoutine(false); setMobileSubView('list'); setLocalSection(next); onSectionChange?.(next);
    setEditingNote(null); setHoveredTplId(null); setHoveredEx(null); setDesktopDetailOpen(false);
    if (next !== 'notes') setOpenGuide(false);
  };
  const handleOpenGuide = () => {
    setOpenGuide(true); setLocalSection('notes'); onSectionChange?.('notes'); setEditingNote(null);
    setDesktopDetailOpen(false); setMobileSubView('list');
  };
  useEffect(() => {
    if (controlledSection && controlledSection !== localSection) {
      setFromRoutine(false); setMobileSubView('list'); setOpenGuide(false);
      setLocalSection(controlledSection); setDesktopDetailOpen(false); setEditingNote(null);
    }
  }, [controlledSection, localSection]);

  const inFocus = Boolean(activeWorkout || finishedState || activeTimer);
  useImmersiveMode(inFocus, 'training-focus');
  useEffect(() => {
    if (section !== 'routines' || inFocus) return;
    const timer = window.setTimeout(() => void import('../ActiveWorkoutView').catch(() => undefined), 350);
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
  const focusedMuscles = useMemo<RoutineMuscleHighlight | null>(() => (hoveredEx ? { primary: hoveredEx.primaryMuscles, secondary: hoveredEx.secondaryMuscles } : null), [hoveredEx]);

  const quickCreateExercise = (name: string, kind?: WorkoutKind) => { const c = buildQuickExercise(name, kind); store.saveExercise(c); return c; };
  const ensureExercises = (list: readonly CalisthenicsExercise[]) => {
    const existing = new Set(store.exercises.map((e) => e.id));
    for (const ex of list) if (!existing.has(ex.id)) store.saveExercise(ex);
  };
  const launchTemplate = (tpl: WorkoutTemplate, warmedUp = false, gentle = false) => {
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    if (adjusted.kind === 'mobility') setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'mobility', config: buildMobilityPresetFromTemplate(adjusted, store.exercises) });
    else setActiveWorkout({ template: adjusted, warmedUp, gentle });
  };
  const startChecked = (adjusted: WorkoutTemplate, gentle = false) => {
    setCheck(null);
    unlockWorkoutAudio();
    if (warmupChecked) {
      const warmup = resolveWarmupForRoutine(adjusted, store.settings, store.exercises);
      setActiveTimer({ title: adjusted.name, templateId: adjusted.id, variant: 'warmup', config: warmup.timerConfig, nextTemplate: adjusted, nextGentle: gentle });
      return;
    }
    setActiveWorkout({ template: adjusted, warmedUp: false, gentle });
  };
  const handlePrimaryStart = (tpl: WorkoutTemplate, adapt = false) => {
    setSelectedTplId(tpl.id);
    if (tpl.kind === 'mobility') { unlockWorkoutAudio(); launchTemplate(tpl); return; }
    const adjusted = buildTodayAdjustedTemplate(tpl, getOverridesForTemplate(tpl.id));
    if (adapt) setCheck(adjusted); else startChecked(adjusted, false);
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
    if (!base) { setActiveWorkout({ template: buildFreeSessionTemplate(), warmedUp: false, gentle: true }); return; }
    setActiveWorkout({ template: buildShortSessionTemplate(buildTodayAdjustedTemplate(base, getOverridesForTemplate(base.id)), store.exercises), warmedUp: false, gentle: true });
  };
  const attachSharedLink = (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => {
    if (kind === 'exercise') { const ex = store.exercises.find((e) => e.id === id); if (ex) { store.saveExercise({ ...ex, mediaLinks: [...ex.mediaLinks, link] }); setSelectedExId(ex.id); setSection('exercises'); setDesktopDetailOpen(true); } }
    else if (kind === 'routine') { const tpl = store.templates.find((t) => t.id === id); if (tpl) { store.saveTemplate({ ...tpl, mediaLinks: [...tpl.mediaLinks, link] }); setSelectedTplId(tpl.id); setSection('routines'); } }
    else { const note = store.wikiNotes.find((n) => n.id === id); if (note) { store.saveWikiNote({ ...note, mediaLinks: [...note.mediaLinks, link] }); setSelectedNoteId(note.id); setEditingNote(null); setSection('notes'); setDesktopDetailOpen(true); } }
  };
  const handleSaveQuickSession = (session: WorkoutSession, additions: CalisthenicsExercise[] = [], options?: { skipLink?: boolean }) => {
    additions.forEach(store.saveExercise);
    const prs = computeSessionPrHighlights(session, [...store.exercises, ...additions], store.sessions);
    store.saveSession(session);
    const autoPlantedLeaf = options?.skipLink ? null : (linkedHabit?.onAutoPlant?.(session, { gentle: session.kind === 'mobility' }) ?? null);
    setQuickSessionOpen(false);
    setFinishedState({ session, prs, suggestions: [], autoPlantedLeaf });
  };

  return {
    todayEquipment, setTodayEquipment, setOverride, section, setSection, fromRoutine, setFromRoutine,
    desktopDetailOpen, setDesktopDetailOpen, mobileSheetOpen, setMobileSheetOpen, mobileSubView, setMobileSubView,
    selectedTplId, setSelectedTplId, setHoveredTplId, setHoveredEx, selectedExId, setSelectedExId,
    selectedNoteId, setSelectedNoteId, editingNote, setEditingNote, activeWorkout, setActiveWorkout,
    finishedState, setFinishedState, muscleSheet, setMuscleSheet, desktopSelection, setDesktopSelection,
    editingExercise, setEditingExercise, editingTemplate, setEditingTemplate, warmupEditorOpen, setWarmupEditorOpen,
    confirmDeleteSpec, setConfirmDeleteSpec, historyOpen, setHistoryOpen, quickSessionOpen, setQuickSessionOpen,
    timerSetupOpen, setTimerSetupOpen, openGuide, equipmentOpen, setEquipmentOpen, swapOpen, setSwapOpen,
    gentleOpen, setGentleOpen, warmupChecked, toggleWarmupChecked, activeTimer, setActiveTimer,
    aiSheet, setAiSheet, prefill, setPrefill, check, setCheck, inFocus, backFromExercise, handleOpenGuide,
    todayWellbeing, selectedTemplate, selectedExercise, selectedNote, currentOverrides, routineMuscles, focusedMuscles,
    quickCreateExercise, ensureExercises, startChecked, handlePrimaryStart, startMobilityQuick, startLightSession,
    attachSharedLink, handleSaveQuickSession,
  };
}
