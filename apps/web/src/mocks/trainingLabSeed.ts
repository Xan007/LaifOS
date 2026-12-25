import {
  createMobilityPresetData,
  createOptionalStarterLibrary,
  createStarterWikiNotes,
  defaultPresetForMode,
  type CalisthenicsExercise,
  type MuscleFeelLog,
  type SavedWorkoutTimer,
  type TrainingSettings,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';

export function buildTrainingLabSeed() {
  const nowMs = Date.now();
  const iso = (hoursAgo: number) => new Date(nowMs - hoursAgo * 3_600_000).toISOString();
  const { exercises, templates } = createOptionalStarterLibrary(iso(360));
  const mobility = createMobilityPresetData('mob-full-8', iso(340), templates.length);

  const enrichedExercises: CalisthenicsExercise[] = [
    ...exercises.map((ex) => {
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
    }),
    ...mobility.exercises,
  ];

  const allTemplates: WorkoutTemplate[] = [...templates, mobility.template];

  const sessions: WorkoutSession[] = [
    {
      id: 'ses-lab-push-4',
      templateId: 'tpl-starter-push-core',
      templateName: 'Empuje y Core',
      kind: 'strength',
      warmedUp: true,
      startedAt: iso(17),
      finishedAt: iso(16.5),
      entries: [
        {
          exerciseId: 'ex-pushup',
          exerciseName: 'Flexiones normales',
          loadNote: '+5 kg',
          exerciseNote: 'Bajar más lento en la excéntrica y bloquear arriba',
          sets: [
            { repsOrSec: 10, completed: true, effort: 'good' },
            { repsOrSec: 9, completed: true, effort: 'hard' },
            { repsOrSec: 8, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-pike-pushup',
          exerciseName: 'Flexiones en pica',
          sets: [
            { repsOrSec: 7, completed: true, effort: 'hard' },
            { repsOrSec: 6, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-plank',
          exerciseName: 'Plancha frontal',
          sets: [
            { repsOrSec: 40, completed: true, effort: 'good' },
            { repsOrSec: 35, completed: true, effort: 'good' },
          ],
        },
      ],
      bodyFeelAfter: 'tired',
      updatedAt: iso(16.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-mob-1',
      templateId: mobility.template.id,
      templateName: mobility.template.name,
      kind: 'mobility',
      startedAt: iso(30),
      finishedAt: iso(29.85),
      entries: [],
      updatedAt: iso(29.85),
      deletedAt: null,
    },
    {
      id: 'ses-lab-legs',
      templateId: 'tpl-starter-legs',
      templateName: 'Piernas',
      kind: 'strength',
      startedAt: iso(54),
      finishedAt: iso(53.5),
      entries: [
        {
          exerciseId: 'ex-squat',
          exerciseName: 'Sentadilla libre',
          sets: [
            { repsOrSec: 14, completed: true, effort: 'good' },
            { repsOrSec: 12, completed: true, effort: 'good' },
            { repsOrSec: 12, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-glute-bridge',
          exerciseName: 'Puente de glúteo',
          sets: [
            { repsOrSec: 12, completed: true, effort: 'good' },
            { repsOrSec: 12, completed: true, effort: 'good' },
          ],
        },
      ],
      bodyFeelAfter: 'good',
      updatedAt: iso(53.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-pull',
      templateId: 'tpl-starter-pull',
      templateName: 'Tirón',
      kind: 'strength',
      startedAt: iso(96),
      finishedAt: iso(95.5),
      entries: [
        {
          exerciseId: 'ex-pullup',
          exerciseName: 'Dominadas',
          loadNote: 'Banda ligera',
          exerciseNote: 'Mantener hombros lejos de orejas',
          sets: [
            { repsOrSec: 6, completed: true, effort: 'good' },
            { repsOrSec: 5, completed: true, effort: 'hard' },
            { repsOrSec: 5, completed: true, effort: 'hard' },
          ],
        },
        {
          exerciseId: 'ex-australian-row',
          exerciseName: 'Remo australiano',
          sets: [
            { repsOrSec: 10, completed: true, effort: 'good' },
            { repsOrSec: 10, completed: true, effort: 'good' },
          ],
        },
      ],
      bodyFeelAfter: 'good',
      updatedAt: iso(95.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-push-3',
      templateId: 'tpl-starter-push-core',
      templateName: 'Empuje y Core',
      kind: 'strength',
      startedAt: iso(140),
      finishedAt: iso(139.5),
      entries: [
        { exerciseId: 'ex-pushup', sets: [{ repsOrSec: 9, completed: true }, { repsOrSec: 8, completed: true }] },
        { exerciseId: 'ex-plank', sets: [{ repsOrSec: 35, completed: true }] },
      ],
      updatedAt: iso(139.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-push-2',
      templateId: 'tpl-starter-push-core',
      templateName: 'Empuje y Core',
      kind: 'strength',
      startedAt: iso(220),
      finishedAt: iso(219.5),
      entries: [
        { exerciseId: 'ex-pushup', sets: [{ repsOrSec: 8, completed: true }, { repsOrSec: 7, completed: true }] },
        { exerciseId: 'ex-plank', sets: [{ repsOrSec: 30, completed: true }] },
      ],
      updatedAt: iso(219.5),
      deletedAt: null,
    },
    {
      id: 'ses-lab-push-1',
      templateId: 'tpl-starter-push-core',
      templateName: 'Empuje y Core',
      kind: 'strength',
      startedAt: iso(310),
      finishedAt: iso(309.5),
      entries: [
        { exerciseId: 'ex-pushup', sets: [{ repsOrSec: 7, completed: true }, { repsOrSec: 6, completed: true }] },
        { exerciseId: 'ex-plank', sets: [{ repsOrSec: 25, completed: true }] },
      ],
      updatedAt: iso(309.5),
      deletedAt: null,
    },
  ];

  const wikiNotes = createStarterWikiNotes(iso(360));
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

  return {
    exercises: enrichedExercises,
    templates: allTemplates,
    sessions,
    feelLogs: [] as MuscleFeelLog[],
    wikiNotes,
    timers,
    settings,
  };
}
