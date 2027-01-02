import { z } from 'zod';
import {
  calisthenicsExerciseSchema,
  exerciseModeSchema,
  exerciseMotionSpecSchema,
  movementPatternSchema,
  muscleGroupSchema,
  trainingEquipmentSchema,
  trainingWikiNoteSchema,
  workoutKindSchema,
  workoutSessionSchema,
  workoutTemplateExerciseSchema,
  workoutTemplateSchema,
} from '../../../schemas/index.ts';
import {
  normalizeMotionSpec,
  resolveExerciseMotionStatus,
  validateMotionSpec,
} from '../../../training/index.ts';
import { empty, id, now, store, text, tool } from '../base.ts';

const exercisesStore = store('training_exercise', calisthenicsExerciseSchema);
const templatesStore = store('training_template', workoutTemplateSchema);
const sessionsStore = store('training_session', workoutSessionSchema);
const wikiStore = store('training_wiki', trainingWikiNoteSchema);

const routineExerciseInputSchema = z.object({
  exerciseId: id,
  targetSets: z.number().int().min(1).max(20).optional(),
  targetRepsOrSec: z.number().int().min(1).max(600).optional(),
  restSeconds: z.number().int().min(0).max(600).optional(),
  repRangeMin: z.number().int().min(1).max(600).optional(),
  repRangeMax: z.number().int().min(1).max(600).optional(),
  tempo: z.string().trim().max(24).optional(),
  note: z.string().trim().max(300).optional(),
  groupId: z.string().trim().min(1).max(64).optional(),
  motionSpec: exerciseMotionSpecSchema.optional(),
});

export const trainingTools = [
  tool(
    'training',
    'list_training_routines',
    'Listar rutinas de entreno/calistenia con sus ejercicios resueltos, series, repeticiones y descansos',
    'read',
    empty,
    async (_, c) => {
      const [templates, exercises] = await Promise.all([templatesStore.list(c), exercisesStore.list(c)]);
      const byId = new Map(exercises.map((e) => [e.id, e]));
      return templates
        .filter((t) => !t.archived)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((t) => ({
          id: t.id,
          name: t.name,
          kind: t.kind ?? 'strength',
          executionStyle: t.executionStyle ?? 'sets',
          notes: t.notes,
          exercises: t.exercises.map((item) => {
            const ex = byId.get(item.exerciseId);
            return {
              ...item,
              exerciseName: ex?.name ?? item.exerciseId,
              mode: ex?.mode ?? 'reps',
              equipment: ex?.equipment ?? 'none',
            };
          }),
        }));
    },
  ),
  tool(
    'training',
    'list_training_exercises',
    'Listar catálogo de ejercicios de calistenia/entreno disponibles en la bóveda',
    'read',
    empty,
    async (_, c) => {
      const items = await exercisesStore.list(c);
      return items.map((e) => ({
        id: e.id,
        name: e.name,
        pattern: e.pattern,
        mode: e.mode,
        equipment: e.equipment,
        primaryMuscles: e.primaryMuscles,
        cue: e.cue,
        notes: e.notes,
        ...resolveExerciseMotionStatus(e),
      }));
    },
  ),
  tool(
    'training',
    'list_training_sessions',
    'Consultar historial reciente de sesiones de entrenamiento completadas',
    'read',
    empty,
    async (_, c) => {
      const sessions = await sessionsStore.list(c);
      return sessions
        .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
        .slice(0, 15)
        .map((s) => ({
          id: s.id,
          templateName: s.templateName,
          startedAt: s.startedAt,
          finishedAt: s.finishedAt,
          bodyFeelAfter: s.bodyFeelAfter,
          note: s.note,
          entries: s.entries.map((e) => ({
            exerciseName: e.exerciseName ?? e.exerciseId,
            setsDone: e.sets.filter((st) => st.completed).length,
            totalSets: e.sets.length,
            repsOrSec: e.sets.map((st) => st.repsOrSec),
            effort: e.effort,
          })),
        }));
    },
  ),
  tool(
    'training',
    'list_training_notes',
    'Consultar apuntes y notas personales del módulo de entrenamiento',
    'read',
    empty,
    async (_, c) => {
      const notes = await wikiStore.list(c);
      return notes.map((n) => ({
        id: n.id,
        title: n.title,
        category: n.category,
        content: n.content,
        pinned: n.pinned,
      }));
    },
  ),
  tool(
    'training',
    'create_training_exercise',
    'Crear un ejercicio nuevo en el catálogo de entreno/calistenia',
    'write',
    z.object({
      name: text,
      pattern: movementPatternSchema.optional(),
      mode: exerciseModeSchema.optional(),
      equipment: trainingEquipmentSchema.optional(),
      primaryMuscles: z.array(muscleGroupSchema).max(6).optional(),
      secondaryMuscles: z.array(muscleGroupSchema).max(8).optional(),
      cue: z.string().trim().max(220).optional(),
      notes: z.string().trim().max(4000).optional(),
      motionSpec: exerciseMotionSpecSchema.optional(),
    }),
    async (input, c) => {
      const stamp = now();
      const createdId = crypto.randomUUID();
      const norm = input.motionSpec ? normalizeMotionSpec(input.motionSpec) : undefined;
      const item = calisthenicsExerciseSchema.parse({
        id: createdId,
        name: input.name,
        pattern: input.pattern ?? 'other',
        mode: input.mode ?? 'reps',
        equipment: input.equipment ?? 'none',
        primaryMuscles: input.primaryMuscles ?? [],
        secondaryMuscles: input.secondaryMuscles ?? [],
        ...(input.cue ? { cue: input.cue } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        ...(norm ? { motionSpec: { ...norm.spec, id: norm.spec.id ?? createdId } } : {}),
        mediaLinks: [],
        createdAt: stamp,
        updatedAt: stamp,
      });
      return exercisesStore.save(c, item);
    },
  ),
  tool(
    'training',
    'update_training_exercise',
    'Actualizar nombre, técnica, equipo, músculos o animación de un ejercicio existente',
    'write',
    z.object({
      id,
      name: text.optional(),
      pattern: movementPatternSchema.optional(),
      mode: exerciseModeSchema.optional(),
      equipment: trainingEquipmentSchema.optional(),
      primaryMuscles: z.array(muscleGroupSchema).max(6).optional(),
      secondaryMuscles: z.array(muscleGroupSchema).max(8).optional(),
      cue: z.string().trim().max(220).optional(),
      notes: z.string().trim().max(4000).optional(),
      motionSpec: exerciseMotionSpecSchema.nullable().optional(),
    }),
    async ({ id: exerciseId, motionSpec, ...patch }, c) => {
      const prev = await exercisesStore.get(c, exerciseId);
      const norm = motionSpec ? normalizeMotionSpec(motionSpec) : undefined;
      const next = calisthenicsExerciseSchema.parse({
        ...prev,
        ...patch,
        motionSpec:
          motionSpec === null
            ? undefined
            : norm
              ? { ...norm.spec, id: norm.spec.id ?? prev.id }
              : prev.motionSpec,
        updatedAt: now(),
      });
      return exercisesStore.save(c, next, prev);
    },
  ),
  tool(
    'training',
    'create_training_routine',
    'Crear una rutina de entrenamiento (o variante Casa/Universidad con familyId y animaciones opcionales por ejercicio)',
    'write',
    z.object({
      name: text,
      kind: workoutKindSchema.optional(),
      executionStyle: z.enum(['sets', 'circuit']).optional(),
      familyId: id.optional(),
      notes: z.string().trim().max(4000).optional(),
      exercises: z.array(routineExerciseInputSchema).max(40),
    }),
    async (input, c) => {
      const existing = await templatesStore.list(c);
      const stamp = now();
      const item = workoutTemplateSchema.parse({
        id: crypto.randomUUID(),
        name: input.name,
        kind: input.kind ?? 'strength',
        executionStyle: input.executionStyle ?? 'sets',
        ...(input.familyId ? { familyId: input.familyId } : {}),
        orderIndex: existing.length,
        exercises: input.exercises.map((ex) => {
          const ms = ex.motionSpec ? validateMotionSpec(ex.motionSpec).normalizedSpec ?? ex.motionSpec : undefined;
          return workoutTemplateExerciseSchema.parse({ ...ex, ...(ms ? { motionSpec: ms } : {}) });
        }),
        ...(input.notes ? { notes: input.notes } : {}),
        mediaLinks: [],
        archived: false,
        createdAt: stamp,
        updatedAt: stamp,
      });
      return templatesStore.save(c, item);
    },
  ),
  tool(
    'training',
    'update_training_routine',
    'Editar una rutina de entrenamiento existente (nombre, variante familyId, ejercicios, series, repeticiones, descanso o notas)',
    'write',
    z.object({
      id,
      name: text.optional(),
      kind: workoutKindSchema.optional(),
      executionStyle: z.enum(['sets', 'circuit']).optional(),
      familyId: id.nullable().optional(),
      notes: z.string().trim().max(4000).optional(),
      archived: z.boolean().optional(),
      exercises: z.array(routineExerciseInputSchema).max(40).optional(),
    }),
    async ({ id: routineId, exercises, familyId, ...patch }, c) => {
      const prev = await templatesStore.get(c, routineId);
      const next = workoutTemplateSchema.parse({
        ...prev,
        ...patch,
        familyId: familyId === null ? undefined : (familyId ?? prev.familyId),
        ...(exercises !== undefined
          ? {
              exercises: exercises.map((ex) => {
                const ms = ex.motionSpec ? validateMotionSpec(ex.motionSpec).normalizedSpec ?? ex.motionSpec : undefined;
                return workoutTemplateExerciseSchema.parse({ ...ex, ...(ms ? { motionSpec: ms } : {}) });
              }),
            }
          : {}),
        updatedAt: now(),
      });
      return templatesStore.save(c, next, prev);
    },
  ),
  tool(
    'training',
    'delete_training_routine',
    'Eliminar una rutina de entrenamiento (requiere confirmación)',
    'destructive',
    z.object({ id }),
    async ({ id: routineId }, c) => {
      const prev = await templatesStore.get(c, routineId);
      return templatesStore.save(c, prev, prev, true);
    },
  ),
];
