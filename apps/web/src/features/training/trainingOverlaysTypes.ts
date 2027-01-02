import type {
  CalisthenicsExercise,
  MuscleGroup,
  TimerPresetConfig,
  TodayEquipmentSelection,
  TrainingMediaLink,
  TrainingWikiNote,
  WorkoutKind,
  WorkoutSession,
  WorkoutTemplate,
} from '@laifos/core';
import type { TrainingAiMode } from './TrainingAiSheet';
import type { ConfirmDeleteSpec } from './TrainingConfirmDeleteSheet';
import type { TrainingSidebarSection } from './TrainingSidebar';
import type {
  LinkedTrainingHabitBridge,
  SharedTrainingLink,
  TrainingAiContext,
  TrainingStore,
} from './types';

export interface TrainingOverlaysProps {
  store: TrainingStore;
  ai?: TrainingAiContext;
  linkedHabit?: LinkedTrainingHabitBridge;
  muscleSheet: MuscleGroup | null;
  setMuscleSheet: (m: MuscleGroup | null) => void;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  quickSessionOpen: boolean;
  setQuickSessionOpen: (open: boolean) => void;
  onSaveQuickSession: (session: WorkoutSession, additions?: CalisthenicsExercise[], options?: { skipLink?: boolean }) => void;
  timerSetupOpen: boolean;
  setTimerSetupOpen: (open: boolean) => void;
  equipmentOpen: boolean;
  setEquipmentOpen: (open: boolean) => void;
  todayEquipment: TodayEquipmentSelection;
  onChangeTodayEquipment: (next: TodayEquipmentSelection) => void;
  swapOpen: boolean;
  setSwapOpen: (open: boolean) => void;
  swapTemplate: WorkoutTemplate | null;
  swapOverrides: Readonly<Record<number, string>>;
  onSelectSwapOverride: (idx: number, replacementId: string | null) => void;
  gentleOpen: boolean;
  setGentleOpen: (open: boolean) => void;
  onLightSession: () => void;
  onMobilityQuick: () => void;
  onRestDay: () => void;
  onStartTimer: (config: TimerPresetConfig, title?: string) => void;
  editingExercise: CalisthenicsExercise | 'new' | null;
  setEditingExercise: (ex: CalisthenicsExercise | 'new' | null) => void;
  editingTemplate: WorkoutTemplate | 'new' | null;
  setEditingTemplate: (tpl: WorkoutTemplate | 'new' | null) => void;
  warmupEditorOpen: boolean;
  setWarmupEditorOpen: (open: boolean) => void;
  warmupTemplate: WorkoutTemplate | null;
  confirmDeleteSpec: ConfirmDeleteSpec | null;
  setConfirmDeleteSpec: (spec: ConfirmDeleteSpec | null) => void;
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  aiSheet: { mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null;
  setAiSheet: (s: { mode: TrainingAiMode; tpl?: WorkoutTemplate | null } | null) => void;
  prefill: { links: TrainingMediaLink[]; title: string } | null;
  setPrefill: (p: { links: TrainingMediaLink[]; title: string } | null) => void;
  setSection: (s: TrainingSidebarSection) => void;
  setSelectedExId: (id: string) => void;
  setSelectedTplId: (id: string) => void;
  setSelectedNoteId: (id: string) => void;
  setEditingNote: (note: TrainingWikiNote | 'new' | null) => void;
  quickCreateExercise: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
  ensureExercises: (list: readonly CalisthenicsExercise[]) => void;
  attachSharedLink: (kind: 'exercise' | 'routine' | 'wiki', id: string, link: TrainingMediaLink) => void;
  onStartAdapted: (tpl: WorkoutTemplate) => void;
}
