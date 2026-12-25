import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calisthenicsExerciseSchema,
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  createStarterWikiNotes,
  muscleFeelLogSchema,
  pickNextSession,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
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
import { useVault } from '../../vault/VaultContext';
import type { TrainingStore } from '../../training/types';
import {
  defaultTrainingSettings,
  pruneExerciseFromTemplates,
  pruneExerciseProgressionLinks,
  sortByFinishedDesc,
  sortByName,
  sortWiki,
} from './vaultTrainingHelpers';

export function useVaultTraining(): TrainingStore {
  const { status, getRepo, agentRevision } = useVault();
  const repo = useMemo(() => (status === 'unlocked' ? getRepo() : undefined), [status, getRepo]);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const [failures, setFailures] = useState(0);

  const [exercises, setExercises] = useState<CalisthenicsExercise[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [feelLogs, setFeelLogs] = useState<MuscleFeelLog[]>([]);
  const [wikiNotes, setWikiNotes] = useState<TrainingWikiNote[]>([]);
  const [timers, setTimers] = useState<SavedWorkoutTimer[]>([]);
  const [settings, setSettings] = useState<TrainingSettings>(() => defaultTrainingSettings());

  const revKey = [
    agentRevision.training_exercise ?? 0,
    agentRevision.training_template ?? 0,
    agentRevision.training_session ?? 0,
    agentRevision.muscle_feel_log ?? 0,
    agentRevision.training_wiki ?? 0,
    agentRevision.training_settings ?? 0,
    agentRevision.training_timer ?? 0,
  ].join(':');

  const writes = useRef(Promise.resolve());
  const enqueue = useCallback((task: () => Promise<unknown>) => {
    writes.current = writes.current.then(task).then(
      () => setWriteFailed(false),
      () => {
        setWriteFailed(true);
        setFailures((c) => c + 1);
      },
    );
  }, []);

  useEffect(() => {
    if (!repo) {
      setLoading(false);
      return;
    }
    let active = true;
    Promise.all([
      repo.list('training_exercise', calisthenicsExerciseSchema),
      repo.list('training_template', workoutTemplateSchema),
      repo.list('training_session', workoutSessionSchema),
      repo.list('muscle_feel_log', muscleFeelLogSchema),
      repo.list('training_wiki', trainingWikiNoteSchema),
      repo.get('training_settings', trainingSettingsSchema, 'training-settings'),
      repo.list('training_timer', savedWorkoutTimerSchema),
    ])
      .then(async ([ex, tpl, ses, feels, wiki, cfg, tmr]) => {
        if (!active) return;
        const nowIso = new Date().toISOString();
        let nextSettings = cfg ?? defaultTrainingSettings(nowIso);
        let nextWiki = wiki;

        if (!nextSettings.wikiSeeded && wiki.length === 0) {
          const seeded = createStarterWikiNotes(nowIso);
          nextWiki = seeded;
          nextSettings = { ...nextSettings, wikiSeeded: true, updatedAt: nowIso };
          for (const note of seeded) {
            await repo.put('training_wiki', trainingWikiNoteSchema, note, { updatedAt: nowIso });
          }
          await repo.put('training_settings', trainingSettingsSchema, nextSettings, { updatedAt: nowIso });
        }

        if (!active) return;
        setExercises(sortByName(ex));
        setTemplates(tpl.filter((t) => !t.archived).sort((a, b) => a.orderIndex - b.orderIndex));
        setSessions(sortByFinishedDesc(ses));
        setFeelLogs(feels.sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)));
        setWikiNotes(sortWiki(nextWiki));
        setTimers(sortByName(tmr));
        setSettings(nextSettings);
        setLoading(false);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!active || repo.signal.aborted) return;
        setLoadFailed(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo, revKey, failures]);

  const muscleMap = useMemo(
    () => computeMuscleReadiness(sessions, exercises, feelLogs),
    [sessions, exercises, feelLogs],
  );

  const nextSession = useMemo(
    () => pickNextSession(templates, sessions, exercises, muscleMap, settings),
    [templates, sessions, exercises, muscleMap, settings],
  );

  const saveExercise = useCallback((exercise: CalisthenicsExercise) => {
    if (!repo) return;
    const now = new Date().toISOString();
    const next = { ...exercise, updatedAt: now, deletedAt: null };
    setExercises((prev) => sortByName([...prev.filter((e) => e.id !== next.id), next]));
    enqueue(() => repo.put('training_exercise', calisthenicsExerciseSchema, next, { updatedAt: now }));
  }, [repo, enqueue]);
  const deleteExercise = useCallback((id: string) => {
    if (!repo) return;
    const now = new Date().toISOString();
    const { nextExercises, changed: changedEx } = pruneExerciseProgressionLinks(exercises, id, now);
    const { nextTemplates, changed: changedTpl } = pruneExerciseFromTemplates(templates, id, now);
    setExercises(nextExercises);
    setTemplates(nextTemplates);
    enqueue(async () => {
      await repo.softDelete('training_exercise', calisthenicsExerciseSchema, id);
      for (const ex of changedEx) await repo.put('training_exercise', calisthenicsExerciseSchema, ex, { updatedAt: now });
      for (const tpl of changedTpl) await repo.put('training_template', workoutTemplateSchema, tpl, { updatedAt: now });
    });
  }, [repo, exercises, templates, enqueue]);
  const saveTemplate = useCallback((template: WorkoutTemplate) => {
    if (!repo) return;
    const now = new Date().toISOString();
    const next = { ...template, updatedAt: now, deletedAt: null };
    setTemplates((prev) => [...prev.filter((t) => t.id !== next.id), next].sort((a, b) => a.orderIndex - b.orderIndex));
    enqueue(() => repo.put('training_template', workoutTemplateSchema, next, { updatedAt: now }));
  }, [repo, enqueue]);
  const deleteTemplate = useCallback((id: string) => {
    if (!repo) return;
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    enqueue(() => repo.softDelete('training_template', workoutTemplateSchema, id));
  }, [repo, enqueue]);

  const reorderTemplates = useCallback(
    (orderedIds: string[]) => {
      if (!repo) return;
      const now = new Date().toISOString();
      const byId = new Map(templates.map((t) => [t.id, t]));
      const nextList: WorkoutTemplate[] = [];
      orderedIds.forEach((id, idx) => {
        const item = byId.get(id);
        if (item) nextList.push({ ...item, orderIndex: idx, updatedAt: now });
      });
      setTemplates(nextList);
      enqueue(async () => {
        for (const tpl of nextList) {
          await repo.put('training_template', workoutTemplateSchema, tpl, { updatedAt: now });
        }
      });
    },
    [repo, templates, enqueue],
  );

  const updateSettings = useCallback(
    (patch: Partial<Omit<TrainingSettings, 'id'>>) => {
      if (!repo) return;
      const now = new Date().toISOString();
      setSettings((prev) => {
        const next: TrainingSettings = { ...prev, ...patch, id: 'training-settings', updatedAt: now };
        enqueue(() => repo.put('training_settings', trainingSettingsSchema, next, { updatedAt: now }));
        return next;
      });
    },
    [repo, enqueue],
  );

  const saveSession = useCallback(
    (session: WorkoutSession) => {
      if (!repo) return;
      const now = new Date().toISOString();
      const next = { ...session, updatedAt: now, deletedAt: null };
      setSessions((prev) => sortByFinishedDesc([...prev.filter((s) => s.id !== next.id), next]));
      if (settings.nextTemplateId && session.templateId === settings.nextTemplateId) {
        updateSettings({ nextTemplateId: null });
      }
      enqueue(() => repo.put('training_session', workoutSessionSchema, next, { updatedAt: now }));
    },
    [repo, enqueue, settings.nextTemplateId, updateSettings],
  );

  const deleteSession = useCallback((id: string) => {
    if (!repo) return;
    setSessions((prev) => prev.filter((s) => s.id !== id));
    enqueue(() => repo.softDelete('training_session', workoutSessionSchema, id));
  }, [repo, enqueue]);

  const logMuscleFeel = useCallback(
    (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => {
      if (!repo) return;
      const now = new Date().toISOString();
      const entry: MuscleFeelLog = {
        id: crypto.randomUUID(),
        muscle,
        status,
        note: note?.trim() || undefined,
        recordedAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      setFeelLogs((prev) => [entry, ...prev]);
      enqueue(() => repo.put('muscle_feel_log', muscleFeelLogSchema, entry, { updatedAt: now }));
    },
    [repo, enqueue],
  );

  const saveWikiNote = useCallback(
    (note: TrainingWikiNote) => {
      if (!repo) return;
      const now = new Date().toISOString();
      const next = { ...note, updatedAt: now, deletedAt: null };
      setWikiNotes((prev) => sortWiki([...prev.filter((n) => n.id !== next.id), next]));
      enqueue(() => repo.put('training_wiki', trainingWikiNoteSchema, next, { updatedAt: now }));
    },
    [repo, enqueue],
  );

  const deleteWikiNote = useCallback(
    (id: string) => {
      if (!repo) return;
      setWikiNotes((prev) => prev.filter((n) => n.id !== id));
      enqueue(() => repo.softDelete('training_wiki', trainingWikiNoteSchema, id));
    },
    [repo, enqueue],
  );

  const saveTimer = useCallback((timer: SavedWorkoutTimer) => {
    if (!repo) return;
    const now = new Date().toISOString();
    const next = { ...timer, updatedAt: now, deletedAt: null };
    setTimers((prev) => sortByName([...prev.filter((t) => t.id !== next.id), next]));
    enqueue(() => repo.put('training_timer', savedWorkoutTimerSchema, next, { updatedAt: now }));
  }, [repo, enqueue]);
  const deleteTimer = useCallback((id: string) => {
    if (!repo) return;
    setTimers((prev) => prev.filter((t) => t.id !== id));
    enqueue(() => repo.softDelete('training_timer', savedWorkoutTimerSchema, id));
  }, [repo, enqueue]);

  const loadOptionalStarterLibrary = useCallback(() => {
    if (!repo) return;
    const now = new Date().toISOString();
    const { exercises: exSeed, templates: tplSeed } = createOptionalStarterLibrary(now);
    const existingEx = new Set(exercises.map((e) => e.id));
    const existingTpl = new Set(templates.map((t) => t.id));
    const addEx = exSeed.filter((e) => !existingEx.has(e.id));
    const addTpl = tplSeed.filter((t) => !existingTpl.has(t.id));
    setExercises((prev) => [...prev, ...addEx].sort((a, b) => a.name.localeCompare(b.name, 'es')));
    setTemplates((prev) => [...prev, ...addTpl].sort((a, b) => a.orderIndex - b.orderIndex));
    enqueue(async () => {
      for (const e of addEx) await repo.put('training_exercise', calisthenicsExerciseSchema, e, { updatedAt: now });
      for (const t of addTpl) await repo.put('training_template', workoutTemplateSchema, t, { updatedAt: now });
    });
  }, [repo, exercises, templates, enqueue]);

  return {
    loading,
    loadFailed,
    writeFailed,
    exercises,
    templates,
    sessions,
    feelLogs,
    wikiNotes,
    timers,
    settings,
    muscleMap,
    nextSession,
    saveExercise, deleteExercise, saveTemplate, deleteTemplate, reorderTemplates, saveSession, deleteSession,
    logMuscleFeel, saveWikiNote, deleteWikiNote, saveTimer, deleteTimer, updateSettings, loadOptionalStarterLibrary,
  };
}
