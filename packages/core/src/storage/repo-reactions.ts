import { decryptPayload, utf8Decode } from "@laifos/crypto";
import type { EncryptedRecord } from "../schemas/vault.ts";
import { habitLogSchema } from "../schemas/habits.ts";
import { planSchema } from "../schemas/plans.ts";
import { buildRecordAad } from "./encrypted-repo.ts";

export async function notifyHabitMark(
  getKey: () => CryptoKey,
  listeners: ReadonlySet<(mark: "positive" | "negative") => void>,
  previous: EncryptedRecord | null | undefined,
  value: unknown,
): Promise<void> {
  try {
    const log = habitLogSchema.parse(value);
    let positive = 0;
    let negative = 0;
    if (previous) {
      const aad = buildRecordAad("habit_log", previous.id);
      const bytes = await decryptPayload(getKey(), previous.envelope, aad);
      try {
        const old = habitLogSchema.parse(JSON.parse(utf8Decode(bytes)));
        positive = old.positiveCount;
        negative = old.negativeCount;
      } finally {
        bytes.fill(0);
      }
    }
    if (log.positiveCount > positive) {
      for (const notify of listeners) notify("positive");
    } else if (log.negativeCount > negative) {
      for (const notify of listeners) notify("negative");
    }
  } catch {
    // Optional reactions must never fail a committed write.
  }
}

export async function notifyPlanProgress(
  getKey: () => CryptoKey,
  listeners: ReadonlySet<(complete: boolean) => void>,
  previous: EncryptedRecord,
  value: unknown,
): Promise<void> {
  try {
    const bytes = await decryptPayload(getKey(), previous.envelope, buildRecordAad("plan", previous.id));
    try {
      const old = planSchema.parse(JSON.parse(utf8Decode(bytes))).stages.flatMap((stage) => stage.steps);
      const steps = planSchema.parse(value).stages.flatMap((stage) => stage.steps);
      const pending = new Set(old.filter((step) => !step.done).map((step) => step.id));
      if (steps.some((step) => step.done && pending.has(step.id))) {
        for (const notify of listeners) notify(steps.every((step) => step.done));
      }
    } finally {
      bytes.fill(0);
    }
  } catch {
    // Optional feedback must never interrupt a committed write.
  }
}
