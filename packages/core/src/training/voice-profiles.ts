import type { WorkoutVoicePrefs } from "./voice-preferences.ts";

export type WorkoutVoiceProfileId = "full" | "short" | "silent";

export interface WorkoutVoiceProfileSpec {
  readonly id: WorkoutVoiceProfileId;
  readonly label: string;
  readonly description: string;
}

export const WORKOUT_VOICE_PROFILES: readonly WorkoutVoiceProfileSpec[] = [
  {
    id: "full",
    label: "Guía completa",
    description: "Te dice qué ejercicio sigue, cuenta los descansos y te avisa al final.",
  },
  {
    id: "short",
    label: "Solo avisos cortos",
    description: "Cuenta atrás 3-2-1 y pitidos suaves, sin hablar mucho.",
  },
  {
    id: "silent",
    label: "Silencio",
    description: "Solo visual, sin sonidos.",
  },
];

export function resolveWorkoutVoiceProfile(
  prefs: Pick<WorkoutVoicePrefs, "mode" | "minimal">,
): WorkoutVoiceProfileId {
  if (prefs.mode === "muted") return "silent";
  if (prefs.mode === "beeps" || prefs.minimal) return "short";
  return "full";
}

export function applyWorkoutVoiceProfile(
  profile: WorkoutVoiceProfileId,
): Partial<WorkoutVoicePrefs> {
  if (profile === "silent") {
    return { mode: "muted", cheers: false };
  }
  if (profile === "short") {
    return {
      mode: "voice",
      minimal: true,
      countdown: "3",
      countdownBeeps: true,
      cheers: false,
      tickMode: "off",
    };
  }
  return {
    mode: "voice",
    minimal: false,
    transitions: true,
    restWarnings: true,
    halfway: true,
    tenSecWarning: true,
    announceExerciseNames: true,
    countdown: "3",
    countdownBeeps: true,
    cheers: false,
  };
}
