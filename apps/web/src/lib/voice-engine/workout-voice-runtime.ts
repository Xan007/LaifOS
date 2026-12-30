import { COUNTDOWN, WORKOUT_CUES } from '@laifos/core';
import {
  createVoiceRuntime,
  type VoiceRuntime,
  type VoiceRuntimeConfig,
  type VoiceSpeakPriority,
} from './voice-runtime';

export type { VoiceRuntimeConfig, VoiceSpeakPriority };
export type WorkoutVoiceRuntime = VoiceRuntime;

const WORKOUT_VOCABULARY = new Set<string>([...COUNTDOWN, ...Object.values(WORKOUT_CUES)]);

export function createWorkoutVoiceRuntime(config: VoiceRuntimeConfig): WorkoutVoiceRuntime {
  return createVoiceRuntime({
    ...config,
    fixedVocabulary: WORKOUT_VOCABULARY,
    allowDynamicCloud: false,
    allowFreeFishLive: false,
    awaitDeviceEnd: false,
    labelFormat: 'workout',
  });
}
