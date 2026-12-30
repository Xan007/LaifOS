import type { AiChatRequest, AiChatResponse, EmotionCheckIn, MediaSource, Thought } from '@laifos/core';

export interface JournalEmotion {
  id: string;
  label: string;
  custom?: boolean;
}

export interface JournalTemplate {
  id: string;
  name: string;
  shortLabel: string;
  questions: string[];
  builtin?: boolean;
}

export interface JournalAiOpinion {
  summary: string;
  questions: string[];
  includedLimits: boolean;
  generatedAt: string;
}

export interface JournalAiReflection {
  text: string;
  questions?: string[];
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  title: string;
  date: string; // ISO string YYYY-MM-DD
  createdAt?: string;
  updatedAt: string; // ISO timestamp
  contentDoc?: Record<string, unknown>;
  coverSource?: MediaSource;
  stickerSource?: MediaSource;
  coverUrl?: string;
  coverLabel?: string;
  stickerUrl?: string;
  stickerLabel?: string;
  templateId: string;
  emotions: string[];
  analysis?: import('@laifos/core').MapAnalysis;
  analysisHash?: string;
  emotionCheckIns?: EmotionCheckIn[];
  contentHtml: string;
  forReread: boolean;
  aiSummary?: string;
  aiReflection?: JournalAiReflection;
  /** @deprecated Legacy summary field kept for backward compatibility. */
  daySummary?: string;
  /** @deprecated Legacy opinion field kept for backward compatibility. */
  aiOpinion?: JournalAiOpinion;
  /** Hints used by the /dev/ui semantic search preview */
  concepts: string[];
}

export interface JournalChatContext {
  entryId: string;
  title: string;
  date: string;
  excerpt: string;
  emotions: string[];
  aiSummary: string;
  questions: string[];
  includedLimits: boolean;
  initialDraft?: string;
}

export interface SemanticMatch {
  entry: JournalEntry;
  reason: string;
}

export interface EmotionsModalProps {
  open: boolean;
  entry: JournalEntry;
  emotions: JournalEmotion[];
  onCreateEmotion: (label: string) => JournalEmotion;
  onSave: (nextEmotionIds: string[]) => void;
  onClose: () => void;
}

export interface EmotionExplorerProps {
  open: boolean;
  entry: JournalEntry;
  entries?: readonly JournalEntry[];
  emotions: JournalEmotion[];
  customTriggerTags?: readonly string[];
  onCreateEmotion: (label: string) => JournalEmotion;
  onCreateTriggerTag?: (tag: string) => void;
  onSave: (nextEmotionIds: string[], nextCheckIns: EmotionCheckIn[]) => void;
  onClose: () => void;
}

export interface EntryCanvasProps {
  detailAssistant?: {
    runChat: (request: AiChatRequest) => Promise<AiChatResponse>;
    demo: boolean;
  };
  selectedEntry: JournalEntry;
  allEntries?: readonly JournalEntry[];
  customTriggerTags?: readonly string[];
  onCreateTriggerTag?: (tag: string) => void;
  updateEntry: (id: string, patch: Partial<JournalEntry>) => void;
  templates: JournalTemplate[];
  emotions: JournalEmotion[];
  handleCreateEmotion: (label: string) => JournalEmotion;
  saveTemplate: (template: JournalTemplate) => void;
  handleDeleteCurrentEntry: () => void;
  sidebarOpen: boolean;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  showNotice: (message: string) => void;
  renderOpinion?: (close: () => void) => React.ReactNode;
  onContinueInChat?: (context: JournalChatContext) => void;
  thoughts?: readonly Thought[];
  onOpenThought?: (thought: Thought) => void;
  onSaveAsThought?: (entry: JournalEntry) => void;
}

export interface JournalSession {
  entries: JournalEntry[];
  selectedId: string;
  mobileScreen: 'history' | 'editor';
}

export type HistoryViewMode = 'list' | 'grid';
export type SearchMode = 'text' | 'semantic';

export interface JournalHistoryProps {
  entries: JournalEntry[];
  emotions: JournalEmotion[];
  templates: JournalTemplate[];
  selectedId: string | null;
  dark: boolean;
  viewMode: HistoryViewMode;
  onChangeViewMode: (mode: HistoryViewMode) => void;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  onSelectEntry: (id: string) => void;
  onNewEntry: () => void;
  onPickRandom: (pool: JournalEntry[]) => void;
}

export interface ThoughtsWorkspaceState {
  thoughts: readonly Thought[];
  createThought: (draft: {
    id?: string;
    rereadMode?: Thought['rereadMode'];
    title: string;
    body: string;
    readWhen: string;
    linkedEmotions: string[];
    linkedTriggers: string[];
    topics: string[];
    tinyStep: string;
  }) => Promise<Thought> | Thought;
  updateThought: (id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => Promise<void> | void;
  deleteThought: (id: string) => Promise<void> | void;
  markHelpful: (id: string) => Promise<void> | void;
  appendPostscript: (id: string, text: string) => Promise<void> | void;
}
