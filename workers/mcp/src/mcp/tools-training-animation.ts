import {
  BUILT_IN_MOTION_CATALOG,
  getMotionAnimationGuide,
  resolveBuiltInMotionId,
  validateMotionSpec,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { EXERCISE_MOTION_SPEC_JSON_SCHEMA } from "./tools-training-motion-schema.ts";

const trainingAnimationArgsSchema = z
  .object({
    exerciseName: z.string().trim().min(1).max(120).optional(),
    alias: z.string().trim().max(120).optional(),
    motionSpec: z.unknown().optional(),
  })
  .strict();

export const TRAINING_ANIMATION_TOOL: McpToolDef = {
  name: "laifos_training_animation",
  description:
    "Guía y validador biomecánico de animaciones de ejercicios (sin guardar cambios). Sin motionSpec: devuelve coordenadas (260×156, suelo y=136), alcances, catálogo completo de props nativos (rings, mat, jumpRope, weightedStick, abWheel, dumbbell, kettlebell, barbell, etc.), reglas de cuello neutro y ejemplos JSON listos; si pasas exerciseName comprueba primero si ya existe en builtInMotionCatalog (44 de fábrica). Con motionSpec: simula el ciclo completo (t=0..1), detecta cuellos rotos, brazos/piernas inalcanzables (>105%), torso encogido, suelo atravesado o props desconectados, y devuelve diagnósticos accionables + normalizedMotionSpec listo para guardar con laifos_training_mutate.",
  action: "read",
  entityType: "training_exercise",
  inputSchema: {
    type: "object",
    properties: {
      exerciseName: {
        type: "string",
        description: "Opcional: nombre del ejercicio para comprobar si ya está cubierto por builtInMotionCatalog.",
      },
      alias: {
        type: "string",
        description: "Opcional: nombre alternativo/en inglés del ejercicio.",
      },
      motionSpec: EXERCISE_MOTION_SPEC_JSON_SCHEMA,
    },
  },
  execute: async (_repo, rawArgs) => {
    const args = trainingAnimationArgsSchema.parse(rawArgs ?? {});
    const builtInId = args.exerciseName
      ? resolveBuiltInMotionId({ name: args.exerciseName, alias: args.alias })
      : undefined;
    const builtInEntry = builtInId
      ? BUILT_IN_MOTION_CATALOG.find((item) => item.id === builtInId)
      : undefined;

    if (args.motionSpec === undefined) {
      return {
        mode: "guide",
        ...(args.exerciseName
          ? {
              builtInMatch: builtInEntry
                ? {
                    matched: true,
                    builtInMotionId: builtInEntry.id,
                    name: builtInEntry.name,
                    recommendation:
                      "Este ejercicio ya tiene animación de fábrica. Reutilízala omitiendo motionSpec, salvo que quieras una variante con otro equipo (ej. Casa vs Universidad).",
                  }
                : {
                    matched: false,
                    recommendation:
                      "No está en builtInMotionCatalog. Diseña un motionSpec con los props nativos y valídalo aquí antes de guardarlo con laifos_training_mutate.",
                  },
            }
          : {}),
        guide: getMotionAnimationGuide(),
      };
    }

    const report = validateMotionSpec(args.motionSpec);
    return {
      mode: "validate",
      valid: report.valid,
      issues: report.issues,
      fixes: report.fixes,
      ...(report.metrics ? { metrics: report.metrics } : {}),
      ...(report.normalizedSpec ? { normalizedMotionSpec: report.normalizedSpec } : {}),
      ...(builtInEntry
        ? {
            builtInMatch: {
              matched: true,
              builtInMotionId: builtInEntry.id,
              name: builtInEntry.name,
              note: "Ya existe una animación de fábrica para este nombre; guarda motionSpec solo si necesitas sobrescribirla o usar otro equipo.",
            },
          }
        : {}),
      nextStep: report.valid
        ? "Animación biomecánicamente válida. Puedes guardarla con laifos_training_mutate (en create/update_exercise o en exercises[i].motionSpec para variantes de rutina)."
        : "Corrige los errores listados en issues y vuelve a validar con laifos_training_animation antes de guardar.",
    };
  },
};
