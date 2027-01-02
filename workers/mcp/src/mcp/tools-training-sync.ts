import {
  calisthenicsExerciseSchema,
  dailyLeaf,
  evaluateWeeklyQuota,
  findLinkedHabitsForSession,
  habitLogSchema,
  habitSchema,
  resolveWorkoutLeafKind,
  sessionCivilDate,
  trainingSettingsSchema,
  workoutTemplateSchema,
  type WorkoutSession,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import {
  buildWeeklyQuotaSummary,
  reconcileAndPersistHabitBurns,
  todayCivilDate,
  type WeeklyQuotaSummary,
} from "./tools-habits-helpers.ts";

export interface LinkedHabitSyncUpdate {
  habitId: string;
  habitName: string;
  date: string;
  leafType: "full" | "minimal";
  planted: boolean;
  alreadyExisted: boolean;
  weeklyQuota: WeeklyQuotaSummary;
}

export async function syncSessionToLinkedHabits(
  repo: McpVaultRepo,
  session: WorkoutSession,
  options?: { gentle?: boolean; now?: Date },
): Promise<LinkedHabitSyncUpdate[]> {
  const nowDate = options?.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const evalToday = todayCivilDate(nowDate);

  const [habitRecs, habitLogRecs, templateRecs, exerciseRecs, settingsRec] = await Promise.all([
    repo.list("habit", habitSchema),
    repo.list("habit_log", habitLogSchema),
    repo.list("training_template", workoutTemplateSchema),
    repo.list("training_exercise", calisthenicsExerciseSchema),
    repo.get("training_settings", trainingSettingsSchema, "training-settings"),
  ]);

  const matchedHabits = findLinkedHabitsForSession(
    habitRecs.map((h) => h.data),
    session,
    templateRecs.map((t) => t.data),
    exerciseRecs.map((e) => e.data),
    settingsRec?.data.linkedHabitId,
  );
  if (matchedHabits.length === 0) return [];

  const recById = new Map(habitRecs.map((rec) => [rec.data.id, rec]));
  const leafType = resolveWorkoutLeafKind(session, { gentle: options?.gentle });
  const date = sessionCivilDate(session);
  const cleanNote = session.templateName.replace(/[\r\n]+/g, " ").trim().slice(0, 240) || undefined;
  const updates: LinkedHabitSyncUpdate[] = [];

  for (const matched of matchedHabits) {
    const habitRec = recById.get(matched.id);
    if (!habitRec) continue;

    const ownLogRecs = habitLogRecs.filter((l) => l.data.habitId === habitRec.data.id);
    const existingPositive = ownLogRecs.find((l) => l.data.date === date && Boolean(dailyLeaf(l.data)));

    if (existingPositive) {
      const ownLogs = ownLogRecs.map((l) => l.data);
      updates.push({
        habitId: habitRec.data.id,
        habitName: habitRec.data.name,
        date,
        leafType: dailyLeaf(existingPositive.data) ?? leafType,
        planted: false,
        alreadyExisted: true,
        weeklyQuota: buildWeeklyQuotaSummary(evaluateWeeklyQuota(habitRec.data, ownLogs, evalToday)),
      });
      continue;
    }

    const existingRow = ownLogRecs.find((l) => l.data.date === date);
    const nextLog = existingRow
      ? {
          ...existingRow.data,
          positiveCount: Math.max(existingRow.data.positiveCount, 1),
          leafType,
          note: existingRow.data.note ?? cleanNote,
          updatedAt: nowIso,
        }
      : {
          id: crypto.randomUUID(),
          habitId: habitRec.data.id,
          date,
          positiveCount: 1,
          negativeCount: 0,
          leafType,
          ...(cleanNote ? { note: cleanNote } : {}),
          updatedAt: nowIso,
        };

    await repo.put("habit_log", habitLogSchema, nextLog, {
      baseVersion: existingRow ? existingRow.version : 0,
      updatedAt: nowIso,
    });

    const nextOwnLogs = existingRow
      ? ownLogRecs.map((l) => (l.data.id === existingRow.data.id ? nextLog : l.data))
      : [...ownLogRecs.map((l) => l.data), nextLog];

    const { habit: finalHabit } = await reconcileAndPersistHabitBurns(repo, habitRec, nextOwnLogs, nowIso);
    updates.push({
      habitId: finalHabit.id,
      habitName: finalHabit.name,
      date,
      leafType,
      planted: true,
      alreadyExisted: false,
      weeklyQuota: buildWeeklyQuotaSummary(evaluateWeeklyQuota(finalHabit, nextOwnLogs, evalToday)),
    });
  }

  return updates;
}
