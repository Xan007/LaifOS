import { useMemo } from 'react';
import type { Plan as CorePlan } from '@laifos/core';
import type {
  AppSidebarData,
  HabitsSubView,
  JournalSubView,
  PlansSubView,
  SidebarSyncIndicator,
  TrainingSubSection,
} from '../../../components/layout/AppSidebarTypes';
import type { Habit } from '../../habits/habits';
import { color } from '../../habits/leaves';
import { getPlanAttention } from '../../plans/planDates';
import { useToday } from '../../schedule/useToday';
import type { SettingsTab } from '../../settings/SettingsLayout';
import type { useVaultSync } from '../../sync/useVaultSync';
import type { ViewId } from '../navigation';

function buildSyncIndicator(
  sync: ReturnType<typeof useVaultSync>,
  onOpenSync: () => void,
): SidebarSyncIndicator {
  if (sync.syncStatus === 'syncing' && sync.syncIndicatorVisible) {
    return { state: 'syncing', label: 'Sincronizando bóveda…', onClick: onOpenSync };
  }
  if (sync.syncStatus === 'error') {
    return { state: 'error', label: sync.syncError || 'Error de sincronización', onClick: onOpenSync };
  }
  if (sync.syncStatus === 'local') {
    return { state: 'offline', label: 'Solo en este dispositivo (configurar nube)', onClick: onOpenSync };
  }
  return { state: 'idle', label: 'Sincronización al día', onClick: onOpenSync };
}

export function useVaultSidebarData(params: {
  view: ViewId;
  simpleView: boolean;
  journalSubView: JournalSubView;
  habitsSubView: HabitsSubView;
  trainingSection: TrainingSubSection;
  plansSubView: PlansSubView;
  habits: readonly Habit[];
  selectedHabitId?: string;
  plans: readonly CorePlan[];
  selectedPlanId?: string;
  sync: ReturnType<typeof useVaultSync>;
  showPetsButton: boolean;
  themeOpen: boolean;
  onSelectToday: () => void;
  onSelectUniversity?: () => void;
  onOpenAssistant: () => void;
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
  onOpenSettings: (tab?: SettingsTab) => void;
}): AppSidebarData {
  const {
    view, simpleView, journalSubView, habitsSubView, trainingSection, plansSubView,
    habits, selectedHabitId, plans, selectedPlanId, sync, showPetsButton, themeOpen,
    onSelectToday, onOpenSearch, onSelectJournal, onNewJournalEntry, onSelectTrees,
    onNewTree, onSelectTraining, onSelectPlans, onNewPlan, onToggleSimpleView,
    onToggleTheme, onOpenSettings,
  } = params;

  const activeTrees = useMemo(
    () =>
      habits
        .filter((h) => !h.paused)
        .map((h) => ({ id: h.id, label: h.label, dotColor: color(h, 'full') })),
    [habits],
  );

  const today = useToday();

  const planItems = useMemo(
    () =>
      plans.map((p) => {
        const attention = getPlanAttention(p, today);
        return {
          id: p.id,
          label: p.title,
          dotColor: p.followTheme ? 'var(--accent)' : `oklch(0.68 0.14 ${p.colorHue})`,
          dueToday: Boolean(attention?.isDueToday),
        };
      }),
    [plans, today],
  );

  const resolvedTreeId = selectedHabitId ?? (activeTrees.length === 1 ? activeTrees[0]?.id : undefined);
  const resolvedPlanId = selectedPlanId ?? planItems[0]?.id;

  return {
    view,
    simpleView,
    journalSubView,
    habitsSubView,
    trainingSection,
    plansSubView,
    trees: activeTrees,
    selectedTreeId: resolvedTreeId,
    plans: planItems,
    selectedPlanId: resolvedPlanId,
    syncIndicator: buildSyncIndicator(sync, () => onOpenSettings('sync')),
    showPetsButton,
    themeOpen,
    onSelectToday,
    onSelectUniversity: params.onSelectUniversity,
    onOpenAssistant: params.onOpenAssistant,
    onOpenSearch,
    onSelectJournal,
    onNewJournalEntry,
    onSelectTrees,
    onNewTree,
    onSelectTraining,
    onSelectPlans,
    onNewPlan,
    onToggleSimpleView,
    onToggleTheme,
    onOpenSettings: () => onOpenSettings('base'),
    onOpenPets: () => onOpenSettings('entities'),
  };
}
