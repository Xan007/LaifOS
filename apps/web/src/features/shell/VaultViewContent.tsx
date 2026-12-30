import { leaves } from '../habits/leaves';
import { Album } from '../album/Album';
import { journalDate } from '@laifos/core';
import { serializeJournalForAi, type Thought } from '@laifos/core';
import { AnimatePresence } from 'motion/react';
import type { ReactNode } from 'react';
import type { NavigationController } from '../../lib/navigation-history';
import type { TrainingSidebarSection } from '../training/TrainingSidebar';
import type { SettingsTab } from '../settings/SettingsLayout';
import { TodayView } from '../today/TodayView';
import { fromVault, VaultPlansView } from '../plans/VaultPlansView';
import { resetCorePlan } from '../plans/planDates';
import { uniqueCourses } from '../plans/taskDates';
import { HabitsView, UniversityView, VaultChatView, VaultJournalView, VaultSettingsView } from './viewModules';
import { ViewTransition } from './ViewTransition';
import type { ViewId } from './navigation';
import type { useVaultHabits } from '../vault/hooks/useVaultHabits';
import type { useVaultJournal } from '../vault/hooks/useVaultJournal';
import type { useVaultPlans } from '../vault/hooks/useVaultPlans';
import type { useVaultThoughts } from '../vault/hooks/useVaultThoughts';
import type { useVaultChat } from '../vault/hooks/useVaultChat';
import type { useVaultToday } from '../vault/hooks/useVaultToday';
import type { useTodayEntry } from './hooks/useTodayEntry';
import type { SharedTrainingLink } from '../training/types';
import type { TodayFocusMode } from '../today/arrival/types';

export interface VaultViewContentProps {
  view: ViewId;
  activeIsToday: boolean;
  simpleView: boolean;
  studioActive: boolean;
  studioLink: ReactNode;
  training: import('../training/types').TrainingStore;
  habitsState: ReturnType<typeof useVaultHabits>;
  journalState: ReturnType<typeof useVaultJournal>;
  plansState: ReturnType<typeof useVaultPlans>;
  thoughtsState: ReturnType<typeof useVaultThoughts>;
  chatState: ReturnType<typeof useVaultChat>;
  timer: import('../today/useShortBlock').ShortBlock;
  dayTools: ReturnType<typeof import('../today/useDayTools').useDayTools>;
  todayBase: ReturnType<typeof useVaultToday>;
  todayEntry: ReturnType<typeof useTodayEntry>;
  rescueThought: Thought | null;
  suggestedThought: Thought | null;
  selectedHabitId: string | undefined;
  habitsSubView: 'trees' | 'training';
  setHabitsSubView: (next: 'trees' | 'training') => void;
  trainingSection: TrainingSidebarSection;
  setTrainingSection: (next: TrainingSidebarSection) => void;
  selectedPlanId: string | undefined;
  setSelectedPlanId: (id: string | undefined) => void;
  newTreeKey: number;
  newPlanKey: number;
  newJournalKey: number;
  settingsTab?: SettingsTab;
  incomingShare: SharedTrainingLink | null;
  onClearIncomingShare: () => void;
  selectedJournalId: string | null;
  selectedThoughtId: string | null;
  journalSubView: 'entries' | 'thoughts' | 'map';
  plansSubView: 'plans' | 'pending' | 'shopping';
  navigationHistory: NavigationController | null;
  setSimpleView: (next: boolean) => void;
  setView: (next: ViewId, restore?: boolean) => void;
  setQuick: (next: boolean) => void;
  setSelectedHabitId: (id: string | undefined) => void;
  setSelectedJournalId: (id: string | null) => void;
  setSelectedThoughtId: (id: string | null) => void;
  setJournalSubView: (next: 'entries' | 'thoughts' | 'map') => void;
  setPlansSubView: (next: 'plans' | 'pending' | 'shopping') => void;
  onOpenThought: (id: string) => void;
  openSettings: (tab?: SettingsTab) => void;
  onCreateHabit: () => void;
  handleOpenJournalToday: () => void;
  todayFocusMode?: TodayFocusMode;
  onClearTodayFocus?: () => void;
  onOpenArrival?: () => void;
  raffleRequestKey?: number;
}

export function VaultViewContent(p: VaultViewContentProps) {
  const courses = uniqueCourses(p.dayTools.data?.campus?.classes, p.plansState.todos);
  return (
    <Album data={()=>({
      plans:p.plansState.plans.map(fromVault),tasks:{list:p.plansState.todos,write:p.plansState.writeTodo},
      leaves:p.habitsState.habits.reduce((sum,h)=>sum+leaves(h).length,0),
      entries:p.journalState.entries.filter(e=>!e.deletedAt).map(e=>({id:e.id,title:e.title,day:journalDate(e.createdAt)})),
      visit:(where,id)=>{
        p.setSimpleView(false);
        if(where==='moves'){p.setHabitsSubView('training');p.setView('habits')}
        if(where==='trees'){p.setHabitsSubView('trees');p.setView('habits')}
        if(where==='plans'){p.setSelectedPlanId(id);p.setPlansSubView('plans');p.setView('plans')}
        if(where==='journal'){
          if(id)p.setSelectedJournalId(id);
          p.setJournalSubView('entries');p.setView('journal');
        }
      }
    })}>
    <AnimatePresence mode="popLayout" initial={false}>
      {!p.studioActive &&
        (p.activeIsToday ? (
          <ViewTransition key="today-view" kind="today" source={p.habitsState} className="flex flex-1 flex-col">
            <TodayView
              habits={p.habitsState.habits}
              simpleView={p.simpleView}
              onExitSimpleView={() => p.setSimpleView(false)}
              onLogPositive={p.habitsState.handleLogPositive}
              onLogNegative={p.habitsState.handleLogNegative}
              onOpenJournal={p.handleOpenJournalToday}
              onCreateHabit={p.onCreateHabit} writeTodo={p.plansState.writeTodo}
              onOpenHabits={(habitId) => {
                if (habitId) p.setSelectedHabitId(habitId);
                p.setSimpleView(false);
                p.setView('habits');
              }}
              timer={p.timer}
              todos={p.plansState.todos}
              courses={courses}
              plans={p.plansState.plans}
              dayTools={p.dayTools}
              onOpenPending={() => {
                p.setSimpleView(false);
                p.setPlansSubView('pending');
                p.setView('plans');
              }}
              onOpenPlans={() => {
                p.setSimpleView(false);
                p.setPlansSubView('plans');
                p.setView('plans');
              }}
              onOpenPlan={(planId) => {
                p.setSelectedPlanId(planId);
                p.setSimpleView(false);
                p.setPlansSubView('plans');
                p.setView('plans');
              }}
              onRestartPlan={async (planId) => {
                const target = p.plansState.plans.find((plan) => plan.id === planId);
                if (target) await p.plansState.savePlan(resetCorePlan(target));
              }}
              onOpenUniversity={() => {
                p.setSimpleView(false);
                p.setView('university');
              }}
              isVaultMode
              phrase={p.todayBase.phrase}
              selfLimit={p.todayBase.selfLimit}
              othersLimit={p.todayBase.othersLimit}
              rescueThought={p.rescueThought}
              suggestedThought={p.suggestedThought}
              onOpenThought={(thought) => p.onOpenThought(thought.id)}
              focusMode={p.todayFocusMode}
              onClearFocusMode={p.onClearTodayFocus}
              onOpenArrival={p.onOpenArrival}
              raffleRequestKey={p.raffleRequestKey}
            />
          </ViewTransition>
        ) : p.view === 'habits' ? (
          <ViewTransition key="habits-view" kind={p.habitsSubView === 'training' ? 'training' : 'habits'} source={p.habitsState} className="flex flex-1 flex-col">
            <HabitsView trainingStore={p.training}
              habits={p.habitsState.habits}
              initialHabitId={p.selectedHabitId}
              onSelectHabit={p.setSelectedHabitId}
              createRequestKey={p.newTreeKey}
              subView={p.habitsSubView}
              onSubViewChange={(next) => {
                p.setHabitsSubView(next);
                p.navigationHistory?.pushView(next === 'training' ? 'habits:training' : 'habits');
              }}
              trainingSection={p.trainingSection}
              onTrainingSectionChange={p.setTrainingSection}
              incomingShare={p.incomingShare}
              onClearIncomingShare={p.onClearIncomingShare}
              onAddHabit={p.habitsState.handleAddHabit}
              onUpdateHabit={p.habitsState.handleUpdateHabit}
              onDeleteHabit={p.habitsState.handleDeleteHabit}
              onRecord={p.habitsState.recordHabit}
            />
          </ViewTransition>
        ) : p.view === 'journal' ? (
          <ViewTransition key="journal-view" kind={p.journalSubView === 'entries' ? 'journal' : p.journalSubView} source={p.todayEntry} className="flex flex-1 flex-col">
            <VaultJournalView
              journal={p.journalState}
              thoughtsState={p.thoughtsState}
              selectedEntryId={p.selectedJournalId}
              onSelectEntryId={p.setSelectedJournalId}
              selectedThoughtId={p.selectedThoughtId}
              onSelectThoughtId={p.setSelectedThoughtId}
              subView={p.journalSubView}
              onSubViewChange={(next) => {
                p.setJournalSubView(next);
                p.navigationHistory?.pushView(
                  next === 'map' ? 'journal:map' : next === 'thoughts' ? 'journal:thoughts' : 'journal',
                );
              }}
              createEntryRequestKey={p.newJournalKey}
              onOpenSettings={() => p.openSettings()}
              onContinueInChat={(entry, initialDraft) => {
                const summary = entry.aiSummary ?? entry.daySummary;
                const reading = entry.aiReflection?.text ?? entry.aiOpinion?.summary;
                const questions = entry.aiReflection?.questions ?? entry.aiOpinion?.questions;
                p.chatState.startFromJournalEntry({
                  entryId: entry.id,
                  title: entry.title,
                  daySummary: summary,
                  aiSummary: reading,
                  excerpt: summary ? '' : serializeJournalForAi(entry).body.slice(0, 800),
                  questions,
                  initialDraft,
                });
                p.setQuick(true);
              }}
            />
          </ViewTransition>
        ) : p.view === 'plans' ? (
          <ViewTransition key="plans-view" kind="plans" className="flex w-full flex-1 flex-col">
            <VaultPlansView
              vaultPlans={p.plansState}
              courses={courses}
              subView={p.plansSubView}
              onSubViewChange={(next) => {
                p.setPlansSubView(next);
                p.navigationHistory?.pushView(next === 'plans' ? 'plans' : `plans:${next}`);
              }}
              selectedPlanId={p.selectedPlanId}
              onSelectPlan={p.setSelectedPlanId}
              createRequestKey={p.newPlanKey}
            />
          </ViewTransition>
        ) : p.view === 'chat' ? (
          <ViewTransition key="chat-view" kind="chat" source={p.chatState} className="mx-auto w-full max-w-2xl">
            <VaultChatView journalEntries={p.journalState.entries}
              chat={p.chatState}
              onOpenSettings={() => p.openSettings()}
              onOpenJournalEntry={(entryId) => {
                if (entryId.startsWith('tho-') || p.thoughtsState.thoughts.some((t) => t.id === entryId)) {
                  p.onOpenThought(entryId);
                  return;
                }
                p.setSelectedJournalId(entryId);
                p.setSimpleView(false);
                p.setView('journal');
              }}
            />
          </ViewTransition>
        ) : p.view === 'university' ? (
          <ViewTransition key="university-view" kind="university" className="flex flex-1 flex-col">
            <UniversityView tasks={{ list: p.plansState.todos, write: p.plansState.writeTodo }} dayTools={p.dayTools} onAsk={text => {
              p.chatState.prepareQuestion(text);
              p.setQuick(true);
            }} />
          </ViewTransition>
        ) : (
          <ViewTransition
            key="settings-view"
            kind="settings"
            className="mx-auto flex w-full max-w-5xl flex-1 flex-col"
          >
            <VaultSettingsView studioLink={p.studioLink} initialTab={p.settingsTab} />
          </ViewTransition>
        ))}
    </AnimatePresence>
    </Album>
  );
}
