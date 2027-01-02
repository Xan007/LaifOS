import type {
  AiChatRequest,
  AiChatResponse,
  CalisthenicsExercise,
  MuscleFeelLog,
  MuscleFeelStatus,
  MuscleGroup,
  MuscleReadinessMap,
  NextSessionRecommendation,
  RoutineWithVariantsProposal,
  SavedWorkoutTimer,
  TrainingMediaPlatform,
  TrainingSettings,
  TrainingWikiNote,
  WorkoutSession,
  WorkoutTemplate,
} from '@laifos/core';

export type TrainingSectionTab = 'home' | 'library' | 'wiki';

export interface SharedTrainingLink {
  url: string;
  platform: TrainingMediaPlatform;
  title?: string;
  rawText: string;
}

export interface AutoPlantedLeafInfo {
  habitId: string;
  habitLabel: string;
  leafKind: 'full' | 'minimal';
  date: string;
  alreadyHadLeaf: boolean;
  quotaLabel?: string;
}

export interface LinkedTrainingHabitBridge {
  id: string;
  label: string;
  onPlantLeaf: () => void;
  onOpen?: () => void;
  pending?: number;
  quotaLabel?: string;
  atRisk?: boolean;
  warningEs?: string;
  onAutoPlant?: (
    session: WorkoutSession,
    options?: { gentle?: boolean },
  ) => AutoPlantedLeafInfo | null;
  onAdjustPlantedLeaf?: (
    habitId: string,
    date: string,
    action: 'minimal' | 'full' | 'undo',
  ) => void;
}

export interface TrainingAiVariantsParams {
  prompt: string;
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings?: Partial<TrainingSettings>;
  existingTemplate?: WorkoutTemplate | null;
  linkedHabitSummary?: string | null;
  abortSignal?: AbortSignal;
}

export interface TrainingAiContext {
  hasConfiguredModel: boolean;
  modelSummary: string;
  runChat: (request: AiChatRequest) => Promise<AiChatResponse>;
  generateVariants?: (params: TrainingAiVariantsParams) => Promise<RoutineWithVariantsProposal>;
}

export interface TrainingStore {
  loading: boolean;
  loadFailed: boolean;
  writeFailed: boolean;
  exercises: CalisthenicsExercise[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  feelLogs: MuscleFeelLog[];
  wikiNotes: TrainingWikiNote[];
  timers: SavedWorkoutTimer[];
  settings: TrainingSettings;
  muscleMap: MuscleReadinessMap;
  nextSession: NextSessionRecommendation;
  saveExercise: (exercise: CalisthenicsExercise) => void;
  deleteExercise: (id: string) => void;
  saveTemplate: (template: WorkoutTemplate) => void;
  deleteTemplate: (id: string) => void;
  reorderTemplates: (orderedIds: string[]) => void;
  saveSession: (session: WorkoutSession) => void;
  deleteSession: (id: string) => void;
  logMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  saveWikiNote: (note: TrainingWikiNote) => void;
  deleteWikiNote: (id: string) => void;
  saveTimer: (timer: SavedWorkoutTimer) => void;
  deleteTimer: (id: string) => void;
  updateSettings: (patch: Partial<Omit<TrainingSettings, 'id'>>) => void;
  loadOptionalStarterLibrary: () => void;
}
