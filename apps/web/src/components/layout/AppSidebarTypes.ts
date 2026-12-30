import type { ReactNode } from 'react';
import type { ViewId } from '../../features/shell/navigation';

export type JournalSubView = 'entries' | 'thoughts' | 'map';
export type HabitsSubView = 'trees' | 'training';
export type TrainingSubSection = 'routines' | 'exercises' | 'notes';
export type PlansSubView = 'plans' | 'pending' | 'shopping';

export interface SidebarItemSummary {
  id: string;
  label: string;
  dotColor?: string;
  dueToday?: boolean;
}

export interface SidebarSyncIndicator {
  state: 'idle' | 'syncing' | 'error' | 'offline';
  label: string;
  onClick?: () => void;
}

export interface AppSidebarData {
  view: ViewId;
  simpleView: boolean;
  journalSubView: JournalSubView;
  habitsSubView: HabitsSubView;
  trainingSection: TrainingSubSection;
  plansSubView: PlansSubView;
  trees: readonly SidebarItemSummary[];
  selectedTreeId?: string;
  plans: readonly SidebarItemSummary[];
  selectedPlanId?: string;
  syncIndicator?: SidebarSyncIndicator;
  showPetsButton?: boolean;
  themeOpen: boolean;
  onSelectToday: () => void;
  onSelectUniversity?: () => void;
  onOpenAssistant?: () => void;
  onOpenSearch: () => void;
  onSelectJournal: (sub: JournalSubView) => void;
  onNewJournalEntry: () => void;
  onSelectTrees: (treeId?: string) => void;
  onNewTree: () => void;
  onSelectTraining: (section: TrainingSubSection) => void;
  onSelectPlans: (sub: PlansSubView, planId?: string) => void;
  onNewPlan: () => void;
  onToggleSimpleView: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenPets?: () => void;
  devFooter?: ReactNode;
}
