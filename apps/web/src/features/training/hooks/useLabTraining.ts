import { useCallback, useMemo, useState } from 'react';
import {
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  normalizeSupersetGroups,
  pickNextSession,
  type CalisthenicsExercise,
  type MuscleFeelLog,
  type MuscleFeelStatus,
  type MuscleGroup,
  type SavedWorkoutTimer,
  type TrainingSettings,
  type TrainingWikiNote,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { buildTrainingLabSeed } from '../../../mocks/trainingLabSeed';
import type { TrainingStore } from '../types';
export { DEMO_TRAINING_AI } from './demoTrainingAi';

export function useLabTraining(): TrainingStore {
  const initial = useMemo(() => buildTrainingLabSeed(), []);
  const [exercises, setExercises] = useState<CalisthenicsExercise[]>(initial.exercises);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(initial.templates);
  const [sessions, setSessions] = useState<WorkoutSession[]>(() =>
    [...initial.sessions].sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt)),
  );
  const [feelLogs, setFeelLogs] = useState<MuscleFeelLog[]>(initial.feelLogs);
  const [wikiNotes, setWikiNotes] = useState<TrainingWikiNote[]>(initial.wikiNotes);
  const [timers, setTimers] = useState<SavedWorkoutTimer[]>(initial.timers);
  const [settings, setSettings] = useState<TrainingSettings>(initial.settings);

  const muscleMap = useMemo(() => computeMuscleReadiness(sessions, exercises, feelLogs), [sessions, exercises, feelLogs]);
  const nextSession = useMemo(() => pickNextSession(templates, sessions, exercises, muscleMap, settings), [templates, sessions, exercises, muscleMap, settings]);

  const saveExercise = useCallback((ex: CalisthenicsExercise) => {
    setExercises((prev) => [...prev.filter((e) => e.id !== ex.id), { ...ex, updatedAt: new Date().toISOString() }].sort((a, b) => a.name.localeCompare(b.name, 'es')));
  }, []);
  const deleteExercise = useCallback((id: string) => {
    setExercises((prev) =>
      prev
        .filter((e) => e.id !== id)
        .map((e) => ({
          ...e,
          easierId: e.easierId === id ? undefined : e.easierId,
          harderId: e.harderId === id ? undefined : e.harderId,
        })),
    );
    setTemplates((prev) =>
      prev.map((tpl) => ({
        ...tpl,
        exercises: normalizeSupersetGroups(tpl.exercises.filter((it) => it.exerciseId !== id)),
      })),
    );
  }, []);
  const saveTemplate = useCallback((tpl: WorkoutTemplate) => {
    setTemplates((prev) => [...prev.filter((t) => t.id !== tpl.id), { ...tpl, updatedAt: new Date().toISOString() }].sort((a, b) => a.orderIndex - b.orderIndex));
  }, []);
  const deleteTemplate = useCallback((id: string) => setTemplates((prev) => prev.filter((t) => t.id !== id)), []);
  const reorderTemplates = useCallback((orderedIds: string[]) => {
    setTemplates((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      return orderedIds.map((id, i) => ({ ...map.get(id)!, orderIndex: i })).filter(Boolean);
    });
  }, []);
  const updateSettings = useCallback((patch: Partial<Omit<TrainingSettings, 'id'>>) => {
    setSettings((prev) => ({ ...prev, ...patch, id: 'training-settings', updatedAt: new Date().toISOString() }));
  }, []);
  const saveSession = useCallback((ses: WorkoutSession) => {
    setSessions((prev) =>
      [ses, ...prev.filter((s) => s.id !== ses.id)].sort(
        (a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt),
      ),
    );
    setSettings((prev) => (prev.nextTemplateId && ses.templateId === prev.nextTemplateId ? { ...prev, nextTemplateId: null } : prev));
  }, []);
  const deleteSession = useCallback((id: string) => setSessions((prev) => prev.filter((s) => s.id !== id)), []);
  const logMuscleFeel = useCallback((muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => {
    const now = new Date().toISOString();
    setFeelLogs((prev) => [{ id: crypto.randomUUID(), muscle, status, note, recordedAt: now, updatedAt: now }, ...prev]);
  }, []);
  const saveWikiNote = useCallback((note: TrainingWikiNote) => {
    setWikiNotes((prev) => [...prev.filter((n) => n.id !== note.id), { ...note, updatedAt: new Date().toISOString() }].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)));
  }, []);
  const deleteWikiNote = useCallback((id: string) => setWikiNotes((prev) => prev.filter((n) => n.id !== id)), []);
  const saveTimer = useCallback((timer: SavedWorkoutTimer) => {
    setTimers((prev) => [...prev.filter((t) => t.id !== timer.id), { ...timer, updatedAt: new Date().toISOString() }]);
  }, []);
  const deleteTimer = useCallback((id: string) => setTimers((prev) => prev.filter((t) => t.id !== id)), []);
  const loadOptionalStarterLibrary = useCallback(() => {
    const seed = createOptionalStarterLibrary();
    setExercises((prev) => { const ids = new Set(prev.map((e) => e.id)); return [...prev, ...seed.exercises.filter((e) => !ids.has(e.id))]; });
    setTemplates((prev) => { const ids = new Set(prev.map((t) => t.id)); return [...prev, ...seed.templates.filter((t) => !ids.has(t.id))]; });
  }, []);

  return {
    loading: false, loadFailed: false, writeFailed: false,
    exercises, templates, sessions, feelLogs, wikiNotes, timers, settings, muscleMap, nextSession,
    saveExercise, deleteExercise, saveTemplate, deleteTemplate, reorderTemplates, saveSession, deleteSession,
    logMuscleFeel, saveWikiNote, deleteWikiNote, saveTimer, deleteTimer, updateSettings, loadOptionalStarterLibrary,
  };
}
