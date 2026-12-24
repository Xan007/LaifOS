import { UpdateNotice } from '../updates/UpdateNotice';
import { matchWritingsForMoment, serializeJournalForAi } from '@laifos/core';
import { useVaultThoughts } from '../vault/hooks/useVaultThoughts';
import { ThoughtReadModal } from '../journal/thoughts/ThoughtReadModal';
import { useTodayEntry } from './hooks/useTodayEntry';
import { AppFrame } from './AppFrame';
import { VaultPlansView } from '../plans/VaultPlansView';
import { HabitsView, VaultJournalView, VaultChatView, VaultSettingsView } from './viewModules';
import { AgentRoute } from '../chat/AgentRoute';
import { useAgentUI } from '../chat/useAgentUI';
import { useEntityBridge } from '../entities/EntityBridge';
import { startTransition, useEffect, useRef, useState } from 'react';
import { useBackHandler, useNavigationHistory } from '../../lib/navigation-history';
import { AnimatePresence } from 'motion/react';
import { ViewTransition } from './ViewTransition';
import { VaultHeader } from './VaultHeader';
import { ThemePalette } from '../theme/Palette';
import { TodayView } from '../today/TodayView';
import { useVaultChat } from '../vault/hooks/useVaultChat';
import { useVaultHabits } from '../vault/hooks/useVaultHabits';
import { useVaultJournal } from '../vault/hooks/useVaultJournal';
import { useVaultToday } from '../vault/hooks/useVaultToday';
import { useVault } from '../vault/VaultContext';
import { VaultNotices } from './VaultNotices';
import { VaultMediaProvider } from '../vault/VaultMediaContext';
import { resolveKlipyKey, resolveUnsplashKey } from '../../lib/mediaDefaults';
import { useSections } from './hooks/useSections';
import { MobileNav } from './MobileNav';
import { usePlatform } from '@laifos/platform';
import { sendPushHeartbeat } from '../reminders/pushClient';
import { useLocalReminders } from './hooks/useLocalReminders';
import { useAndroidBridge } from './hooks/useAndroidBridge';
import type { ViewId } from './navigation';

export function VaultAppShell() {
  const vault = useVault();
  const platform = usePlatform();
  const navigationHistory = useNavigationHistory();
  const { view, direction, setView: setRawView, selectTab: selectRawTab } = useSections();
  const [simpleView, setSimpleView] = useState(false);

  useEffect(() => {
    if (platform.runtime === 'web') void sendPushHeartbeat();
    const params = new URLSearchParams(window.location.search);
    if (params.get('return') === 'gentle') {
      setSimpleView(true);
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [platform.runtime]);

  const [moving, setMoving] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null);
  const [journalSubView, setJournalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const [plansSubView, setPlansSubView] = useState<'plans' | 'pending'>('plans');
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(undefined);

  const routeKey = (next: ViewId) =>
    next === 'journal' && journalSubView === 'map'
      ? 'journal:map'
      : next === 'journal' && journalSubView === 'thoughts'
        ? 'journal:thoughts'
        : next === 'plans' && plansSubView === 'pending'
          ? 'plans:pending'
          : next;

  const setView = (next: ViewId, restore = false) => {
    navigationHistory?.pushView(routeKey(next));
    setRawView(next, restore);
  };
  const selectTab = (next: ViewId) => {
    if (view !== next) navigationHistory?.pushView(routeKey(next));
    selectRawTab(next);
  };

  useEffect(() => {
    if (!navigationHistory) return;
    navigationHistory.setViewListener((viewId) => {
      const raw = viewId ?? 'today';
      startTransition(() => {
        setSimpleView(false);
        if (raw === 'journal:map') {
          setJournalSubView('map');
          setRawView('journal', true);
        } else if (raw === 'journal:thoughts') {
          setJournalSubView('thoughts');
          setRawView('journal', true);
        } else if (raw === 'journal') {
          setJournalSubView('entries');
          setRawView('journal', true);
        } else if (raw === 'plans:pending') {
          setPlansSubView('pending');
          setRawView('plans', true);
        } else if (raw === 'plans') {
          setPlansSubView('plans');
          setRawView('plans', true);
        } else {
          setRawView(raw as ViewId, true);
        }
      });
    });
    return () => navigationHistory.setViewListener(null);
  }, [navigationHistory, setRawView]);

  useBackHandler(simpleView, () => setSimpleView(false), 'despejar-view');

  const navigate = (next: ViewId) => startTransition(() => setView(next));
  const openSettings = () => {
    setSimpleView(false);
    setView('settings');
  };
  const todayBase = useVaultToday(vault.phrases, vault.boundaries);
  const habitsState = useVaultHabits();
  const journalState = useVaultJournal();
  const thoughtsState = useVaultThoughts(vault.status === 'unlocked' ? vault.getRepo() : null);
  const [readingThoughtId, setReadingThoughtId] = useState<string | null>(null);
  const thoughtRev = vault.agentRevision.thought ?? 0;
  useEffect(() => {
    if (thoughtRev > 0) void thoughtsState.reload();
  }, [thoughtRev]); // eslint-disable-line react-hooks/exhaustive-deps
  const readingThought = readingThoughtId
    ? thoughtsState.thoughts.find((item) => item.id === readingThoughtId) ?? null
    : null;
  const rescueThought = simpleView
    ? matchWritingsForMoment({ lowEnergy: true, limit: 1 }, thoughtsState.thoughts)[0]?.thought ?? null
    : null;
  const entities = useEntityBridge(view, simpleView, openSettings, journalState.saveState);
  const [quick, setQuick] = useState(false);
  const agent = useAgentUI(
    view,
    navigate,
    simpleView,
    setSimpleView,
    selectedJournalId,
    setSelectedJournalId,
    entities,
    todayBase.phrase,
    setQuick,
    journalState.saveState === 'saving',
  );
  const chatState = useVaultChat(agent.ui);
  const dark = vault.settings.theme === 'dark';
  const activeIsToday = simpleView || view === 'today';
  const todayEntry = useTodayEntry(view, journalState, setSelectedJournalId);
  const handleOpenJournalToday = () => {
    todayEntry.writeToday();
    setSimpleView(false);
    setJournalSubView('entries');
    navigationHistory?.pushView('journal');
    setRawView('journal');
  };
  const quickEntry=useRef(handleOpenJournalToday);
  quickEntry.current=()=>{setQuick(false);handleOpenJournalToday()};
  useEffect(()=>platform.windowControl.onQuickEntryShortcut(()=>quickEntry.current()),[platform.windowControl]);
  const activeEntity = entities.activeEntity;
  useLocalReminders();
  useAndroidBridge({
    theme: dark ? 'dark' : 'light',
    phrase: todayBase.phrase ?? null,
    entity: activeEntity,
    onOpenUglyEntry: handleOpenJournalToday,
    onOpenGentleReturn: () => {
      setSimpleView(true);
      setView('today', true);
    },
  });
  return (
    <AgentRoute.Provider value={agent}>
      <VaultMediaProvider
        value={{
          unsplashKey: resolveUnsplashKey(vault.settings.apiKeys.unsplash),
          klipyKey: resolveKlipyKey(vault.settings.apiKeys.klipy),
          onOpenSettings: openSettings,
        }}
      >
        <AppFrame moving={moving} outside={<>
          {!simpleView && <MobileNav view={view} setView={selectTab} />}
          {entities.stage}
          <ThemePalette
            themeOpen={themeOpen}
            setThemeOpen={setThemeOpen}
            dark={dark}
            setDark={(nextDark) => void vault.saveSettings({ theme: nextDark ? 'dark' : 'light' })}
            moving={moving}
            setMoving={setMoving}
            palette={{
              hueA: vault.settings.palette.primaryHue,
              hueB: vault.settings.palette.auraHue,
              intensity: vault.settings.palette.intensity / 100,
            }}
            onPaletteChange={(next) =>
              void vault.saveSettings({
                palette: {
                  ...vault.settings.palette,
                  primaryHue: next.hueA,
                  auraHue: next.hueB,
                  intensity: Math.round(next.intensity * 100),
                },
              })
            }
          />
        </>}>
            <VaultHeader {...{setSimpleView,simpleView,setView,view,navigate,quick,setQuick,chatState,
              openSettings,setSelectedJournalId,setThemeOpen,themeOpen}} />
            {view === 'today' && !simpleView && !quick && !entities.studio && !themeOpen &&
              journalState.saveState !== 'saving' && !habitsState.writeFailed && <UpdateNotice />}
            <VaultNotices
              journalState={journalState}
              openJournal={() => {
                setSimpleView(false);
                setView('journal');
              }}
            />
            <main className="relative flex flex-1 flex-col pt-6 md:pt-8">
              {(activeIsToday || view === 'habits') && habitsState.writeFailed && <p role="alert">No se pudo guardar el cambio de hábitos. Vuelve a intentarlo.</p>}
              <AnimatePresence mode="popLayout" custom={direction}>
                {!entities.studio &&
                  (activeIsToday ? (
                    <ViewTransition key="today-view" kind="today" source={habitsState} className="flex flex-1 flex-col">
                      <TodayView
                        habits={habitsState.habits}
                        simpleView={simpleView}
                        onLogPositive={habitsState.handleLogPositive}
                        onLogNegative={habitsState.handleLogNegative}
                        onOpenJournal={handleOpenJournalToday}
                        onOpenHabits={(habitId) => {
                          if (habitId) setSelectedHabitId(habitId);
                          setSimpleView(false);
                          setView('habits');
                        }}
                        isVaultMode
                        phrase={todayBase.phrase}
                        selfLimit={todayBase.selfLimit}
                        othersLimit={todayBase.othersLimit}
                        rescueThought={rescueThought}
                        onOpenThought={(thought) => setReadingThoughtId(thought.id)}
                      />
                    </ViewTransition>
                  ) : view === 'habits' ? (
                    <ViewTransition key="habits-view" kind="habits" source={habitsState} className="flex flex-1 flex-col">
                      <HabitsView
                        habits={habitsState.habits}
                        initialHabitId={selectedHabitId}
                        onAddHabit={habitsState.handleAddHabit}
                        onUpdateHabit={habitsState.handleUpdateHabit}
                        onDeleteHabit={habitsState.handleDeleteHabit}
                        onRecord={habitsState.recordHabit}
                      />
                    </ViewTransition>
                  ) : view === 'journal' ? (
                    <ViewTransition key="journal-view" kind="journal" source={todayEntry} className="flex flex-1 flex-col">
                      <VaultJournalView
                        journal={journalState}
                        thoughtsState={thoughtsState}
                        selectedEntryId={selectedJournalId}
                        onSelectEntryId={setSelectedJournalId}
                        subView={journalSubView}
                        onSubViewChange={(next) => {
                          setJournalSubView(next);
                          navigationHistory?.pushView(
                            next === 'map' ? 'journal:map' : next === 'thoughts' ? 'journal:thoughts' : 'journal',
                          );
                        }}
                        onOpenSettings={openSettings}
                        onContinueInChat={(entry, initialDraft) => {
                          const summary = entry.aiSummary ?? entry.daySummary;
                          const reading = entry.aiReflection?.text ?? entry.aiOpinion?.summary;
                          const questions = entry.aiReflection?.questions ?? entry.aiOpinion?.questions;
                          chatState.startFromJournalEntry({
                            entryId: entry.id,
                            title: entry.title,
                            daySummary: summary,
                            aiSummary: reading,
                            excerpt: summary ? '' : serializeJournalForAi(entry).body.slice(0, 800),
                            questions,
                            initialDraft,
                          });
                          setQuick(true);
                        }}
                      />
                    </ViewTransition>
                  ) : view === 'plans' ? (
                    <ViewTransition key="plans-view" kind="plans" className="flex w-full flex-1 flex-col">
                      <VaultPlansView
                        subView={plansSubView}
                        onSubViewChange={(next) => {
                          setPlansSubView(next);
                          navigationHistory?.pushView(next === 'pending' ? 'plans:pending' : 'plans');
                        }}
                      />
                    </ViewTransition>
                  ) : view === 'chat' ? (
                    <ViewTransition key="chat-view" kind="chat" source={chatState} className="mx-auto w-full max-w-2xl">
                      <VaultChatView
                        chat={chatState}
                        onOpenSettings={openSettings}
                        onOpenJournalEntry={(entryId) => {
                          if (entryId.startsWith('tho-') || thoughtsState.thoughts.some((t) => t.id === entryId)) {
                            setReadingThoughtId(entryId);
                            return;
                          }
                          setSelectedJournalId(entryId);
                          setSimpleView(false);
                          setView('journal');
                        }}
                      />
                    </ViewTransition>
                  ) : (
                    <ViewTransition
                      key="settings-view" kind="settings"
                      className="mx-auto flex w-full max-w-5xl flex-1 flex-col"
                    >
                      <VaultSettingsView studioLink={entities.link} />
                    </ViewTransition>
                  ))}
              </AnimatePresence>
              {entities.editor}
              <ThoughtReadModal
                thought={readingThought}
                onClose={() => setReadingThoughtId(null)}
                onMarkHelpful={thoughtsState.markHelpful}
                onAppendPostscript={thoughtsState.appendPostscript}
              />
            </main>
        </AppFrame>
      </VaultMediaProvider>
    </AgentRoute.Provider>
  );
}
