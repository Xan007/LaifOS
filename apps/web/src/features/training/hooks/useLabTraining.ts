import { useCallback, useMemo, useState } from 'react';
import {
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  createStarterWikiNotes,
  defaultPresetForMode,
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
import type { TrainingStore } from '../types';
export { DEMO_TRAINING_AI } from './demoTrainingAi';

function buildLabSeed() {
  const nowMs = Date.now();
  const iso = (hoursAgo: number) => new Date(nowMs - hoursAgo * 3_600_000).toISOString();
  const { exercises, templates } = createOptionalStarterLibrary(iso(120));

  const enrichedExercises = exercises.map((ex) => {
    if (ex.id === 'ex-pushup') {
      return {
        ...ex,
        notes: 'Cuidar que no caiga la cadera. Cuando haga 3x12 limpias, probar diamante.',
        mediaLinks: [
          {
            id: 'ml-pushup-yt',
            url: 'https://www.youtube.com/shorts/IODxDxX7oi4',
            platform: 'youtube' as const,
            title: 'Short técnica flexiones',
          },
        ],
      };
    }
    if (ex.id === 'ex-pullup') {
      return {
        ...ex,
        notes: 'Respirar antes de subir y bajar controlado.',
        mediaLinks: [
          {
            id: 'ml-pullup-ig',
            url: 'https://www.instagram.com/reel/C5xDemo123/',
            platform: 'instagram' as const,
            title: 'Reel escápulas en dominada',
          },
        ],
      };
    }
    return ex;
  });

  const sessions: WorkoutSession[] = [
    {
      id: 'ses-lab-push',
      templateId: 'tpl-starter-push-core',
      templateName: 'Empuje y Core',
      startedAt: iso(17),
      finishedAt: iso(16.5),
      entries: [
        {
          exerciseId: 'ex-pushup',
          exerciseName: 'Flexiones normales',
          sets: [
            { repsOrSec: 8, completed: true, effort: 'good' },
            { repsOrSec: 8, completed: true, effort: 'hard' },
            { repsOrSec: 7, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-pike-pushup',
          exerciseName: 'Flexiones en pica',
          sets: [
            { repsOrSec: 6, completed: true, effort: 'hard' },
            { repsOrSec: 6, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-plank',
          exerciseName: 'Plancha frontal',
          sets: [
            { repsOrSec: 30, completed: true, effort: 'good' },
            { repsOrSec: 30, completed: true, effort: 'good' },
          ],
        },
      ],
      bodyFeelAfter: 'tired',
      updatedAt: iso(16.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-legs',
      templateId: 'tpl-starter-legs',
      templateName: 'Piernas',
      startedAt: iso(44),
      finishedAt: iso(43.5),
      entries: [
        {
          exerciseId: 'ex-squat',
          exerciseName: 'Sentadilla libre',
          sets: [
            { repsOrSec: 12, completed: true, effort: 'good' },
            { repsOrSec: 12, completed: true, effort: 'good' },
            { repsOrSec: 10, completed: true, effort: 'hard' },
          ],
        },
      ],
      bodyFeelAfter: 'good',
      updatedAt: iso(43.5),
      deletedAt: null,
    },
  ];

  const wikiNotes = createStarterWikiNotes(iso(120));
  const timers: SavedWorkoutTimer[] = [
    {
      id: 'tmr-lab-tabata',
      name: 'Tabata Core 20/10',
      config: { ...defaultPresetForMode('tabata'), roundLabels: ['Plancha frontal', 'Hollow'] },
      createdAt: iso(96),
      updatedAt: iso(96),
      deletedAt: null,
    },
    {
      id: 'tmr-lab-emom',
      name: 'EMOM 10 min',
      config: { ...defaultPresetForMode('emom'), roundLabels: ['Flexiones normales', 'Sentadilla libre'] },
      createdAt: iso(72),
      updatedAt: iso(72),
      deletedAt: null,
    },
  ];
  const settings: TrainingSettings = {
    id: 'training-settings',
    equipment: ['none', 'pullup_bar'],
    schedulingMode: 'rotation',
    nextTemplateId: null,
    bodyModel: 'male',
    wikiSeeded: true,
    updatedAt: iso(16),
  };

  return { exercises: enrichedExercises, templates, sessions, feelLogs: [] as MuscleFeelLog[], wikiNotes, timers, settings };
}

export function useLabTraining(): TrainingStore {
  const initial = useMemo(() => buildLabSeed(), []);
  const [exercises, setExercises] = useState<CalisthenicsExercise[]>(initial.exercises);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(initial.templates);
  const [sessions, setSessions] = useState<WorkoutSession[]>(initial.sessions);
  const [feelLogs, setFeelLogs] = useState<MuscleFeelLog[]>(initial.feelLogs);
  const [wikiNotes, setWikiNotes] = useState<TrainingWikiNote[]>(initial.wikiNotes);
  const [timers, setTimers] = useState<SavedWorkoutTimer[]>(initial.timers);
  const [settings, setSettings] = useState<TrainingSettings>(initial.settings);

  const muscleMap = useMemo(
    () => computeMuscleReadiness(sessions, exercises, feelLogs),
    [sessions, exercises, feelLogs],
  );
  const nextSession = useMemo(
    () => pickNextSession(templates, sessions, exercises, muscleMap, settings),
    [templates, sessions, exercises, muscleMap, settings],
  );

  const saveExercise = useCallback((ex: CalisthenicsExercise) => {
    setExercises((prev) =>
      [...prev.filter((e) => e.id !== ex.id), { ...ex, updatedAt: new Date().toISOString() }].sort((a, b) =>
        a.name.localeCompare(b.name, 'es'),
      ),
    );
  }, []);
  const deleteExercise = useCallback((id: string) => setExercises((prev) => prev.filter((e) => e.id !== id)), []);
  const saveTemplate = useCallback((tpl: WorkoutTemplate) => {
    setTemplates((prev) =>
      [...prev.filter((t) => t.id !== tpl.id), { ...tpl, updatedAt: new Date().toISOString() }].sort(
        (a, b) => a.orderIndex - b.orderIndex,
      ),
    );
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
  const saveSession = useCallback(
    (ses: WorkoutSession) => {
      setSessions((prev) => [ses, ...prev.filter((s) => s.id !== ses.id)]);
      setSettings((prev) =>
        prev.nextTemplateId && ses.templateId === prev.nextTemplateId ? { ...prev, nextTemplateId: null } : prev,
      );
    },
    [],
  );
  const logMuscleFeel = useCallback((muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => {
    const now = new Date().toISOString();
    setFeelLogs((prev) => [{ id: crypto.randomUUID(), muscle, status, note, recordedAt: now, updatedAt: now }, ...prev]);
  }, []);
  const saveWikiNote = useCallback((note: TrainingWikiNote) => {
    setWikiNotes((prev) =>
      [...prev.filter((n) => n.id !== note.id), { ...note, updatedAt: new Date().toISOString() }].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
  }, []);
  const deleteWikiNote = useCallback((id: string) => setWikiNotes((prev) => prev.filter((n) => n.id !== id)), []);
  const saveTimer = useCallback((timer: SavedWorkoutTimer) => {
    setTimers((prev) => [...prev.filter((t) => t.id !== timer.id), { ...timer, updatedAt: new Date().toISOString() }]);
  }, []);
  const deleteTimer = useCallback((id: string) => setTimers((prev) => prev.filter((t) => t.id !== id)), []);
  const loadOptionalStarterLibrary = useCallback(() => {
    const seed = createOptionalStarterLibrary();
    setExercises((prev) => {
      const ids = new Set(prev.map((e) => e.id));
      return [...prev, ...seed.exercises.filter((e) => !ids.has(e.id))];
    });
    setTemplates((prev) => {
      const ids = new Set(prev.map((t) => t.id));
      return [...prev, ...seed.templates.filter((t) => !ids.has(t.id))];
    });
  }, []);

  return {
    loading: false,
    loadFailed: false,
    writeFailed: false,
    exercises,
    templates,
    sessions,
    feelLogs,
    wikiNotes,
    timers,
    settings,
    muscleMap,
    nextSession,
    saveExercise,
    deleteExercise,
    saveTemplate,
    deleteTemplate,
    reorderTemplates,
    saveSession,
    logMuscleFeel,
    saveWikiNote,
    deleteWikiNote,
    saveTimer,
    deleteTimer,
    updateSettings,
    loadOptionalStarterLibrary,
  };
}
