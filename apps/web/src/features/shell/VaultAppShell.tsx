import { VaultAlbum } from '../album/VaultAlbum';
import { MorningContext, useMorning } from '../today/hooks/useMorning';
import { MorningFocus } from '../today/Morning';
import { routeNames } from '../chat/chatConsent';
import { ArrivalFocus, ExitArrivalFocus, useFocusedAction } from '../today/arrival/ArrivalFocus';
import { ConfirmationHost } from '../../components/ui/ConfirmAction';
import { UpdateNotice } from '../updates/UpdateNotice';
import { useVaultThoughts } from '../vault/hooks/useVaultThoughts';
import { useToday } from '../schedule/useToday';
import { pickTodaySuggestedThought } from '../journal/thoughts/thoughtContent';
import { useTodayEntry } from './hooks/useTodayEntry';
import { UnifiedAppFrame } from '../../components/layout/UnifiedAppFrame';
import { useVaultTraining } from '../vault/hooks/useVaultTraining';
import { AgentRoute } from '../chat/AgentRoute';
import { useAgentUI } from '../chat/useAgentUI';
import { CommandPalette, AskAssistant } from '../chat/CommandPalette';
import { QuickAssistantDrawer } from '../chat/QuickAssistantDrawer';
import { useEntityBridge } from '../entities/EntityBridge';
import { prepareView } from './viewModules';
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useSharedTrainingLink } from '../training/hooks/useSharedTrainingLink';
import { usePendingWorkoutRecovery } from '../training/hooks/usePendingWorkoutRecovery';
import type { SharedTrainingLink } from '../training/types';
import type { TrainingSidebarSection } from '../training/TrainingSidebar';
import { VoiceNavigation } from '../training/VoiceNavigation';
import type { SettingsTab } from '../settings/SettingsLayout';
import { useBackHandler, useNavigationHistory } from '../../lib/navigation-history';
import {
  hydrateAppearanceFromVault,
  toLegacyVaultFields,
  useAppearance,
} from '../../lib/appearance';
import { AppearanceStudio } from '../theme/AppearanceStudio';
import { BlockResult } from '../today/BlockControl';
import { BlockFocusView } from '../today/BlockFocusView';
import { useShortBlock } from '../today/useShortBlock';
import { useDayTools } from '../today/useDayTools';
import { VaultViewContent } from './VaultViewContent';
import { useVaultChat } from '../vault/hooks/useVaultChat';
import { useVaultHabits } from '../vault/hooks/useVaultHabits';
import { useVaultJournal } from '../vault/hooks/useVaultJournal';
import { useVaultPlans } from '../vault/hooks/useVaultPlans';
import { useVaultToday } from '../vault/hooks/useVaultToday';
import { useVault } from '../vault/VaultContext';
import { VaultNotices } from './VaultNotices';
import { VaultMediaProvider } from '../vault/VaultMediaContext';
import { resolveKlipyKey, resolveUnsplashKey } from '../../lib/mediaDefaults';
import { useSections } from './hooks/useSections';
import { useVaultSidebarData } from './hooks/useVaultSidebarData';
import { MobileNav } from './MobileNav';
import { usePlatform } from '@laifos/platform';
import { sendPushHeartbeat } from '../reminders/pushClient';
import { useLocalReminders } from './hooks/useLocalReminders';
import { useAndroidBridge } from './hooks/useAndroidBridge';
import type { ViewId } from './navigation';
import { ArrivalThreshold } from '../today/arrival/ArrivalThreshold';
import { useVaultArrival } from '../today/arrival/useVaultArrival';
import { AnimatePresence } from 'motion/react';
export function VaultAppShell() {
  const vault = useVault();
  const platform = usePlatform();
  const navigationHistory = useNavigationHistory();
  const { view, setView: setRawView, selectTab: selectRawTab } = useSections();
  const [simpleView, setSimpleView] = useState(false);
  const [gentleReturn] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('return') === 'gentle',
  );
  useEffect(() => {
    if (platform.runtime === 'web') void sendPushHeartbeat();
    const params = new URLSearchParams(window.location.search);
    if (params.get('return') === 'gentle') {
      setSimpleView(true);
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [platform.runtime]);
  const [themeOpen, setThemeOpen] = useState(false);
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null);
  const [journalSubView, setJournalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const [plansSubView, setPlansSubView] = useState<'plans' | 'pending' | 'shopping'>('plans');
  const [habitsSubView, setHabitsSubView] = useState<'trees' | 'training'>('trees');
  const [trainingSection, setTrainingSection] = useState<TrainingSidebarSection>('routines');
  const [incomingShare, setIncomingShare] = useState<SharedTrainingLink | null>(null);
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(undefined);
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(undefined);
  const [newTreeKey, setNewTreeKey] = useState(0);
  useEffect(() => {
    if (view !== 'habits' || simpleView || habitsSubView !== 'trees') setNewTreeKey(0);
  }, [view, simpleView, habitsSubView]);
  const [newPlanKey, setNewPlanKey] = useState(0);
  const [newJournalKey, setNewJournalKey] = useState(0);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>(undefined);
  const handleIncomingShare = useCallback(
    (link: SharedTrainingLink) => {
      setIncomingShare(link); setSimpleView(false); setHabitsSubView('training');
      navigationHistory?.pushView('habits:training'); setRawView('habits');
    },
    [navigationHistory, setRawView],
  );
  useSharedTrainingLink(handleIncomingShare);
  const openTrainingFromRecovery = useCallback(() => {
    setSimpleView(false);
    setHabitsSubView('training');
    navigationHistory?.pushView('habits:training');
    setRawView('habits');
  }, [navigationHistory, setRawView]);
  const { savedNotice } = usePendingWorkoutRecovery({
    unlocked: vault.status === 'unlocked',
    getRepo: vault.getRepo,
    refreshData: vault.refreshData,
    onOpenTraining: openTrainingFromRecovery,
  });
  const routeKey = (next: ViewId) =>
    next === 'journal' && journalSubView !== 'entries' ? `journal:${journalSubView}`
      : next === 'plans' && plansSubView !== 'plans' ? `plans:${plansSubView}`
        : next === 'habits' && habitsSubView === 'training' ? 'habits:training' : next;
  const setView = (next: ViewId, restore = false) => {
    navigationHistory?.pushView(routeKey(next));
    setRawView(next, restore);
  };
  useEffect(() => {
    if (view !== 'today' || !window.matchMedia('(width < 48rem)').matches) return;
    const idle = window.requestIdleCallback?.(() => prepareView('journal'));
    return () => { if (idle !== undefined) window.cancelIdleCallback(idle); };
  }, [view]);
  const selectTab = (next: ViewId) => {
    if (view !== next) navigationHistory?.pushView(routeKey(next));
    selectRawTab(next);
  };
  useEffect(() => {
    if (!navigationHistory) return;
    navigationHistory.setViewListener((viewId) => {
      const raw = viewId ?? 'today';
      setSimpleView(false);
      if (raw === 'journal:map' || raw === 'journal:thoughts') {
        setJournalSubView(raw === 'journal:map' ? 'map' : 'thoughts'); setRawView('journal', true);
      } else if (raw === 'journal') {
        setJournalSubView('entries'); setRawView('journal', true);
      } else if (raw === 'plans:pending' || raw === 'plans:shopping') {
        setPlansSubView(raw === 'plans:shopping' ? 'shopping' : 'pending'); setRawView('plans', true);
      } else if (raw === 'plans') {
        setPlansSubView('plans'); setRawView('plans', true);
      } else if (raw === 'habits:training') {
        setHabitsSubView('training'); setRawView('habits', true);
      } else if (raw === 'habits') {
        setHabitsSubView('trees'); setRawView('habits', true);
      } else {
        setRawView(raw as ViewId, true);
      }
    });
    return () => navigationHistory.setViewListener(null);
  }, [navigationHistory, setRawView]);
  useBackHandler(simpleView, () => setSimpleView(false), 'despejar-view');
  const navigate = (next: ViewId) => setView(next);
  const openSettings = (tab?: SettingsTab) => {
    if (tab) setSettingsTab(tab);
    setSimpleView(false);
    setView('settings');
  };
  const todayBase = useVaultToday(vault.phrases, vault.boundaries);
  const dayTools = useDayTools(vault.status === 'unlocked');
  const habitsState = useVaultHabits();
  const journalState = useVaultJournal();
  const plansState = useVaultPlans();
  const thoughtsState = useVaultThoughts(vault.status === 'unlocked' ? vault.getRepo() : null);
  const [selectedThoughtId, setSelectedThoughtId] = useState<string | null>(null);
  const thoughtRev = vault.agentRevision.thought ?? 0;
  useEffect(() => { if (thoughtRev > 0) void thoughtsState.reload(); }, [thoughtRev]); // eslint-disable-line react-hooks/exhaustive-deps
  const openThoughtInShell = useCallback(
    (id: string) => {
      setSelectedThoughtId(id);
      setSimpleView(false);
      setJournalSubView('thoughts');
      navigationHistory?.pushView('journal:thoughts');
      setRawView('journal');
    },
    [navigationHistory, setRawView],
  );
  const currentDay = useToday();
  const dailyWriting = useMemo(
    () => pickTodaySuggestedThought(thoughtsState.thoughts, journalState.entries, journalState.emotions, simpleView),
    [thoughtsState.thoughts, journalState.entries, journalState.emotions, simpleView, currentDay],
  );
  const rescueThought = simpleView ? dailyWriting : null;
  const suggestedThought = simpleView ? null : dailyWriting;
  const openArrivalRef = useRef<() => void>(() => undefined);
  const activeIsToday = simpleView || view === 'today';
  const morning = useMorning(currentDay, activeIsToday);
  const entities = useEntityBridge(
    view,
    simpleView,
    () => openSettings('entities'),
    journalState.saveState,
    () => openArrivalRef.current(),
    activeIsToday && morning.inWindow && (morning.loading || morning.visible),
  );
  const [quick, setQuick] = useState(false);
  const [search, setSearch] = useState(false);
  const [expanded, expand] = useState(false);
  const agent = useAgentUI(view, navigate, simpleView, setSimpleView, selectedJournalId, setSelectedJournalId, entities, todayBase.phrase, setQuick, journalState.saveState === 'saving');
  const chatState = useVaultChat(agent.ui);
  const { isDark: dark } = useAppearance();
  useEffect(() => {
    hydrateAppearanceFromVault(vault.settings.appearance, {
      theme: vault.settings.theme,
      palette: vault.settings.palette,
    });
  }, [vault.settings.appearance, vault.settings.palette, vault.settings.theme]);
  const todayEntry = useTodayEntry(view, journalState, setSelectedJournalId);
  const handleOpenJournalToday = () => {
    todayEntry.writeToday(); setSimpleView(false); setJournalSubView('entries');
    navigationHistory?.pushView('journal'); setRawView('journal');
  };
  const quickEntry = useRef(handleOpenJournalToday);
  quickEntry.current = () => { setQuick(false); handleOpenJournalToday(); };
  useEffect(() => platform.windowControl.onQuickEntryShortcut(() => quickEntry.current()), [platform.windowControl]);
  useLocalReminders();
  const training = useVaultTraining();
  useAndroidBridge({
    morning: morning.config.enabled
      ? morning.day?.freeUntil ? 'completed' : morning.day?.status
      : undefined,
    morningEnd: morning.config.windowEndHour,
    morningLoading: morning.loading,
    theme: dark ? 'dark' : 'light', training, habitsState, plansState, journalState,
    open: action => {
      setSimpleView(false);
      if (action === 'morning') {
        setView('today');
        arrival.closeArrival();
        arrival.finish();
        arrival.clearFocusMode();
        morning.launch();
      } else if (action === 'active-workout' || action === 'entreno') {
        setTrainingSection('routines'); openTrainingFromRecovery();
      } else if (action === 'arboles') {
        setHabitsSubView('trees'); navigationHistory?.pushView('habits'); setRawView('habits');
      } else if (action === 'pending') {
        setPlansSubView('pending'); navigationHistory?.pushView('plans:pending'); setRawView('plans');
      } else setView('today');
    },
    onOpenUglyEntry: handleOpenJournalToday,
    onOpenGentleReturn: () => { setSimpleView(true); setView('today', true); },
  });
  const sidebar = useVaultSidebarData({
    view, simpleView, journalSubView, habitsSubView, trainingSection, plansSubView,
    habits: habitsState.habits, selectedHabitId, plans: plansState.plans, selectedPlanId,
    sync: vault.sync, showPetsButton: platform.capabilities.desktopPetOverlay, themeOpen,
    onSelectToday: () => { setSimpleView(false); setView('today'); },
    onSelectUniversity: () => { setSimpleView(false); setView('university'); },
    onOpenSearch: () => setSearch(true), onOpenAssistant: () => setQuick(true),
    onSelectJournal: (sub) => { setSimpleView(false); if (sub === 'thoughts') { setSelectedThoughtId(null); window.dispatchEvent(new CustomEvent('laifos:thoughts-go-list')); } setJournalSubView(sub); navigationHistory?.pushView(sub === 'entries' ? 'journal' : `journal:${sub}`); setRawView('journal'); },
    onNewJournalEntry: () => { setSimpleView(false); setJournalSubView('entries'); setRawView('journal'); setNewJournalKey((n) => n + 1); },
    onSelectTrees: (id) => { setSelectedHabitId(id); setSimpleView(false); setHabitsSubView('trees'); navigationHistory?.pushView('habits'); setRawView('habits'); },
    onNewTree: () => { setSimpleView(false); setHabitsSubView('trees'); setRawView('habits'); setNewTreeKey((n) => n + 1); },
    onSelectTraining: (sec) => { setSimpleView(false); setHabitsSubView('training'); setTrainingSection(sec); navigationHistory?.pushView('habits:training'); setRawView('habits'); },
    onSelectPlans: (sub, id) => { if (id) setSelectedPlanId(id); setSimpleView(false); setPlansSubView(sub); navigationHistory?.pushView(sub === 'plans' ? 'plans' : `plans:${sub}`); setRawView('plans'); },
    onNewPlan: () => { setSimpleView(false); setPlansSubView('plans'); setRawView('plans'); setNewPlanKey((n) => n + 1); },
    onToggleSimpleView: () => setSimpleView((v) => !v),
    onToggleTheme: () => setThemeOpen((o) => !o),
    onOpenSettings: openSettings,
  });
  const timer = useShortBlock(plansState, ask);
  const arrival = useVaultArrival({
    entities: entities.profiles,
    entries: journalState.entries,
    todos: plansState.todos,
    plans: plansState.plans,
    habits: habitsState.habits,
    trainingCount: training.templates.length,
    dayTools,
    timer,
    phrase: todayBase.phrase,
    rescueThought,
    suggestedThought,
    suppressAutoOpen: morning.inWindow || gentleReturn || Boolean(incomingShare),
    onWriteToday: handleOpenJournalToday,
    onNewJournal: sidebar.onNewJournalEntry,
    onGentleMode: () => { setSimpleView(true); setView('today'); },
    onAskAssistant: ask,
    onOpenThoughts: () => sidebar.onSelectJournal('thoughts'),
    onOpenThought: openThoughtInShell,
    onNewPlan: sidebar.onNewPlan,
    onOpenPlan: (id) => sidebar.onSelectPlans('plans', id),
    onOpenEntities: () => openSettings('entities'),
    onNewHabit: sidebar.onNewTree,
    onOpenUniversity: () => { setSimpleView(false); setView('university'); },
    onOpenTraining: () => sidebar.onSelectTraining('routines'),
    onFocusToday: () => { setSimpleView(false); setView('today'); },
  });
  openArrivalRef.current = arrival.openArrival;
  function skipArrival() {
    arrival.clearFocusMode();
    setSimpleView(false);
    arrival.closeArrival();
  }
  useBackHandler(arrival.open, skipArrival, 'arrival-threshold');
  function ask(text: string) {
    chatState.prepareQuestion(text);
    setQuick(true);
  }
  function openEntry(id: string) {
    setQuick(false); setSelectedJournalId(id); sidebar.onSelectJournal('entries');
  }
  const focused = useFocusedAction(arrival.action, activeIsToday, !simpleView && view === 'journal' && journalSubView === 'entries', arrival.finish);
  useBackHandler(morning.open, morning.pause, 'morning');
  const minimal = morning.open || arrival.open || Boolean(focused);
  function finishFocus() {
    arrival.finish();
    setSimpleView(false);
    arrival.clearFocusMode();
  }
  useBackHandler(Boolean(focused) && !timer.block, finishFocus, 'arrival-focus');
  return (
    <AgentRoute.Provider value={agent}>
      <ConfirmationHost/>
      <VoiceNavigation.Provider value={() => openSettings('voice')}>
      <VaultMediaProvider value={{ unsplashKey: resolveUnsplashKey(vault.settings.apiKeys.unsplash), klipyKey: resolveKlipyKey(vault.settings.apiKeys.klipy), onOpenSettings: () => openSettings('integrations') }}>
        <VaultAlbum plansState={plansState} journalState={journalState} habitsState={habitsState}
          sidebar={sidebar} openEntry={openEntry}>
        <UnifiedAppFrame
          sidebar={sidebar} docked={quick && !expanded}
          minimalChrome={minimal}
          notices={
            minimal ? null : (
            <>
              {view !== 'settings' && !simpleView && !quick && !entities.studio && !themeOpen && journalState.saveState !== 'saving' && !habitsState.writeFailed && <UpdateNotice />}
              {!activeIsToday && timer.done && timer.minimized && <BlockResult timer={timer} />}
              {savedNotice && (
                <p role="status" className="mx-auto mb-2 w-fit rounded-full bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] border border-[var(--line)]">
                  {savedNotice}
                </p>
              )}
              <VaultNotices journalState={journalState} openJournal={() => { setSimpleView(false); setView('journal'); }} />
            </>
            )
          }
          outside={
            <>
              {!simpleView && !minimal && <MobileNav view={view} setView={selectTab} />}
              {timer.block && !timer.minimized && <BlockFocusView timer={timer} />}
              {!minimal && entities.stage}
              <CommandPalette open={search} setOpen={setSearch} sidebar={sidebar} ask={ask}
                entries={journalState.entries} thoughts={thoughtsState.thoughts} todos={plansState.todos}
                training={training} openEntry={openEntry} openThought={openThoughtInShell}
                sync={() => openSettings('sync')} toggleChat={() => setQuick(v => !v)}/>
              <QuickAssistantDrawer journalEntries={journalState.entries} open={quick} setOpen={setQuick} chat={chatState} expanded={expanded}
                expand={expand} section={simpleView ? 'Hoy' : view === 'plans' ? plansSubView : view === 'habits' ? habitsSubView : view}
                onOpenSettings={() => openSettings('integrations')}
                onOpenJournalEntry={id => thoughtsState.thoughts.some(t => t.id === id) ? openThoughtInShell(id) : openEntry(id)}/>
              <AppearanceStudio
                open={themeOpen}
                onClose={() => setThemeOpen(false)}
                onChange={(next) => void vault.saveSettings(toLegacyVaultFields(next))}
              />
            </>
          }
        >
          <MorningContext.Provider value={{
            ...morning,
            companion: simpleView || entities.activeEntity?.sleeping ? undefined : entities.activeEntity,
          }}>
          <ArrivalFocus.Provider value={focused}>
          <main hidden={focused?.id === 'start-block' && !!timer.block && !timer.minimized} className={arrival.open ? 'relative flex flex-1 flex-col' : 'relative flex flex-1 flex-col pt-5 md:pt-7'}>
          {focused && <ExitArrivalFocus finish={finishFocus} />}
            <AnimatePresence mode="wait" initial={false}>
              {morning.open ? (
                <MorningFocus key="morning" />
              ) : arrival.open ? (
                <ArrivalThreshold
                  key="arrival-threshold"
                  scene={arrival.scene}
                  sceneKey={arrival.sceneKey}
                  repo={vault.status === 'unlocked' ? vault.getRepo() : null}
                  onSelectDoor={arrival.selectDoor}
                  ai={arrival.ai}
                  recipients={arrival.ai ? routeNames(vault.settings) : undefined}
                  onSkip={skipArrival}
                />
              ) : (
                <div key="workspace-content" className="flex flex-1 flex-col">
            {(activeIsToday || view === 'habits') && habitsState.writeFailed && <p role="alert">No se pudo guardar el cambio de hábitos. Vuelve a intentarlo.</p>}
            <AskAssistant.Provider value={chatState.generating ? null : context => { chatState.startFromMap(context); setQuick(true); }}><VaultViewContent training={training}
              view={view} activeIsToday={activeIsToday} simpleView={simpleView}
              studioActive={entities.studio} studioLink={entities.link}
              habitsState={habitsState} journalState={journalState} plansState={plansState}
              thoughtsState={thoughtsState} chatState={chatState} todayBase={todayBase} dayTools={dayTools} timer={timer}
              todayEntry={todayEntry} rescueThought={rescueThought} suggestedThought={suggestedThought}
              selectedHabitId={selectedHabitId} habitsSubView={habitsSubView} setHabitsSubView={setHabitsSubView}
              trainingSection={trainingSection} setTrainingSection={setTrainingSection}
              selectedPlanId={selectedPlanId} setSelectedPlanId={setSelectedPlanId}
              onCreateHabit={sidebar.onNewTree} newTreeKey={newTreeKey} newPlanKey={newPlanKey} newJournalKey={newJournalKey}
              settingsTab={settingsTab} incomingShare={incomingShare} onClearIncomingShare={() => setIncomingShare(null)}
              selectedJournalId={selectedJournalId} selectedThoughtId={selectedThoughtId}
              journalSubView={journalSubView} plansSubView={plansSubView}
              navigationHistory={navigationHistory} setSimpleView={setSimpleView} setView={setView}
              setQuick={setQuick} setSelectedHabitId={setSelectedHabitId} setSelectedJournalId={setSelectedJournalId}
              setSelectedThoughtId={setSelectedThoughtId}
              setJournalSubView={setJournalSubView} setPlansSubView={setPlansSubView}
              onOpenThought={openThoughtInShell} openSettings={openSettings}
              handleOpenJournalToday={handleOpenJournalToday}
              todayFocusMode={arrival.focusMode}
              onClearTodayFocus={arrival.clearFocusMode}
              onOpenArrival={arrival.openArrival}
              raffleRequestKey={arrival.raffleRequestKey}
            />
            </AskAssistant.Provider>{entities.editor}
                </div>
              )}
            </AnimatePresence>
          </main>
          </ArrivalFocus.Provider>
          </MorningContext.Provider>
        </UnifiedAppFrame>
        </VaultAlbum>
      </VaultMediaProvider>
      </VoiceNavigation.Provider>
    </AgentRoute.Provider>
  );
}
