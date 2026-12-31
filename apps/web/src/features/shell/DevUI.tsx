import { useWorkspaceHistory } from './hooks/useWorkspaceHistory';
import { Album } from '../album/Album';
import { INITIAL_ENTRIES } from '../journal/journal';
import { ArrivalFocus, ExitArrivalFocus, useFocusedAction } from '../today/arrival/ArrivalFocus';
import { useLabEntities } from '../entities/LabEntities';
import { NavigationHistoryProvider } from '../../lib/navigation-history';
import { timing } from '../../lib/motion';
import { UnifiedAppFrame } from '../../components/layout/UnifiedAppFrame';
import type { AppSidebarData } from '../../components/layout/AppSidebarTypes';
import { MobileNav } from './MobileNav';
import { useSections } from './hooks/useSections';
import { ViewId } from './navigation';
import { useAppearance } from '../../lib/appearance';
import { AppearanceStudio } from '../theme/AppearanceStudio';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import { Skeleton } from '../../components/ui/Skeleton';
import { DevSkeletonShowcase } from './DevSkeletonShowcase';
import { HabitsView } from '../habits/HabitsView';
import { color, leaves } from '../habits/leaves';
import { DEMO_HABIT_ROOT_AI } from './devDemoAi';
import { TodayView } from '../today/TodayView';
import { ArrivalThreshold } from '../today/arrival/ArrivalThreshold';
import { useArrivalController } from '../today/arrival/useArrivalController';
import type { ArrivalDoor, ArrivalSignals, TodayFocusMode } from '../today/arrival/types';
import { getTodayPlans } from '../plans/planDates';
import { getThoughtHeadline } from '../journal/thoughts/thoughtContent';
import { showToday } from '../habits/habitDates';
import { local } from '../schedule/calendar';
import { ChatView } from '../chat/ChatView';
import { useChat } from '../chat/hooks/useChat';
import type { JournalSession } from '../journal/types';
import { JournalEditor } from '../journal/JournalEditor';
import { useDemoThoughts } from '../journal/thoughts/mocks/thoughts';
import { pickTodaySuggestedThought } from '../journal/thoughts/thoughtContent';
import type { AcademicTerm, Campus, Stage } from '@laifos/core';
import { LabPlansView, useLabPlans } from '../plans/LabPlansView';
import { uniqueCourses } from '../plans/taskDates';
import { UniversityView } from '../university/UniversityView';
import { exampleClasses } from '../university/mocks/schedule';
import type { useDayTools } from '../today/useDayTools';
import { reset as resetLabPlan } from '../plans/model';
import { getPlanAttention } from '../plans/planDates';
import { useToday } from '../schedule/useToday';
import type { PlansTabId } from '../plans/PlansHeader';
import type { JournalChatContext } from '../journal/journal';
import { useHabits } from './hooks/useHabits';
import { SettingsView } from '../settings/SettingsView';
import type { SettingsTab } from '../settings/SettingsLayout';
import { DEMO_TRAINING_AI, useLabTraining } from '../training/hooks/useLabTraining';
import { useSharedTrainingLink } from '../training/hooks/useSharedTrainingLink';
import type { TrainingSidebarSection } from '../training/TrainingSidebar';
import { VoiceNavigation } from '../training/VoiceNavigation';
import type { SharedTrainingLink } from '../training/types';

const enterTransition = timing.quick;
const exitTransition = timing.leave;

function ViewTransition({ ref, className, children }: React.ComponentProps<'section'>) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return (
    <motion.section
      ref={ref}
      inert={!present}
      initial={{ opacity: 0, y: reduced ? 0 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: exitTransition }}
      transition={enterTransition}
      style={!present ? { position: 'absolute', insetInline: 0, top: 0, pointerEvents: 'none' } : undefined}
      className={className}
    >
      {children}
    </motion.section>
  );
}

export function DevUI() {
  return <NavigationHistoryProvider labLayers><LabWorkspace /></NavigationHistoryProvider>;
}

function LabWorkspace() {
  const { isDark: dark } = useAppearance();
  const trainingPreview = new URLSearchParams(location.search).get('view') === 'training';
  const { view, setView, selectTab } = useSections(trainingPreview ? 'habits' : 'today');
  const [simpleView, setSimpleView] = useState(false);
  const [todayFocusMode, setTodayFocusMode] = useState<TodayFocusMode>(null);
  const [simulateLoading, setSimulateLoading] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(undefined);
  const [habitsSubView, setHabitsSubView] = useState<'trees' | 'training'>(trainingPreview ? 'training' : 'trees');
  const [trainingSection, setTrainingSection] = useState<TrainingSidebarSection>('routines');
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>(undefined);
  const [journalSubView, setJournalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const [selectedThoughtId, setSelectedThoughtId] = useState<string | null>(null);
  const [plansSubView, setPlansSubView] = useState<PlansTabId>('plans');
  useWorkspaceHistory({
    view, setView, journalSubView, setJournalSubView, plansSubView, setPlansSubView,
    habitsSubView, setHabitsSubView, simpleView, setSimpleView,
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(undefined);
  const [newTreeKey, setNewTreeKey] = useState(0);
  const [newPlanKey, setNewPlanKey] = useState(0);
  useEffect(() => {
    if (view !== 'plans') setNewPlanKey(0);
  }, [view]);
  const [newJournalKey, setNewJournalKey] = useState(0);
  const [incomingShare, setIncomingShare] = useState<SharedTrainingLink | null>(null);
  const labTraining = useLabTraining();
  const labPlans = useLabPlans();
  const [labCampus, setLabCampus] = useState<Campus>(() => ({
    id: 'campus-private',
    classes: exampleClasses,
    links: [
      { id: 'lab-link-1', title: 'Campus virtual', url: 'https://campus.ejemplo.edu' },
      { id: 'lab-link-2', title: 'Biblioteca', url: 'https://biblioteca.ejemplo.edu' },
    ],
    updatedAt: new Date().toISOString(),
  }));
  const [labTerm, setLabTerm] = useState<AcademicTerm | undefined>(() => ({
    id: 'academic-term',
    start: '2026-10-12',
    end: '2027-02-26',
    periods: [
      { start: '2026-10-12', end: '2026-11-22' },
      { start: '2026-11-23', end: '2027-01-17' },
      { start: '2027-01-18', end: '2027-02-26' },
    ],
    updatedAt: new Date().toISOString(),
  }));
  const labDayTools: ReturnType<typeof useDayTools> = useMemo(
    () => ({
      data: { stages: [], campus: labCampus, term: labTerm },
      busy: false,
      error: '',
      retry: () => undefined,
      saveStage: async (_stage: Stage) => true,
      removeStage: async () => true,
      write: async (key, value) => {
        if (key === 'campus' && value) setLabCampus(value as Campus);
        if (key === 'term') setLabTerm(value as AcademicTerm | undefined);
        return true;
      },
    }),
    [labCampus, labTerm],
  );
  const labCourses = useMemo(() => uniqueCourses(labCampus.classes, labPlans.items), [labCampus.classes, labPlans.items]);
  const demoThoughts = useDemoThoughts();
  const suggestedThought = useMemo(
    () => pickTodaySuggestedThought(demoThoughts.thoughts, []),
    [demoThoughts.thoughts],
  );
  const openThoughtInShell = useCallback(
    (id: string) => {
      setSelectedThoughtId(id);
      setSimpleView(false);
      setJournalSubView('thoughts');
      setView('journal');
    },
    [setView],
  );

  const onLabShare = useCallback((link: SharedTrainingLink) => {
    setIncomingShare(link); setSimpleView(false); setHabitsSubView('training'); setView('habits');
  }, [setView]);
  useSharedTrainingLink(onLabShare);

  const navigate = (next: ViewId) => startTransition(() => setView(next));
  const lab = useLabEntities(view === 'settings' && !simpleView, () => { setSimpleView(false); setView('settings'); });
  const state = useHabits();
  const { habits, recordHabit, handleLogPositive, handleLogNegative, handleAddHabit, handleUpdateHabit, handleDeleteHabit } = state;
  const chat = useChat();
  const journal = useRef<JournalSession | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSimpleView(false);
        navigate('chat');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleContinueJournalInChat = (ctx: JournalChatContext) => {
    chat.start(ctx); setSimpleView(false); setView('chat');
  };

  const today = useToday();
  const activeIsToday = simpleView || view === 'today';
  const labSignals = useMemo<ArrivalSignals>(() => {
    const now = new Date();
    const dateStr = local(today).toDateString();
    const duePlan = getTodayPlans(labPlans.list, today)[0];
    const pendingHabit = habits.find(
      (h) => showToday(h, today) && h.kind !== 'negative' && !h.log[dateStr]?.some((m) => m !== 'neg'),
    );
    return {
      now,
      entities: lab.profiles,
      hasJournalToday: false,
      pendingCount: 0,
      canRaffle: false,
      duePlan: duePlan ? { id: duePlan.id, title: duePlan.title, nextStep: duePlan.nextStep } : undefined,
      pendingHabit: pendingHabit
        ? { id: pendingHabit.id, label: pendingHabit.label, minimalDefinition: pendingHabit.minimalDefinition }
        : undefined,
      hasHabits: habits.length > 0,
      hasPlans: labPlans.list.length > 0,
      hasTrainingRoutines: labTraining.templates.length > 0,
      suggestedThought: suggestedThought
        ? { id: suggestedThought.id, headline: getThoughtHeadline(suggestedThought, 48) }
        : undefined,
    };
  }, [today, lab.profiles, labPlans.list, habits, labTraining.templates.length, suggestedThought]);

  const executeLabDoor = useCallback(
    (door: ArrivalDoor) => {
      if (door.id === 'write-today' || door.id === 'write-free') {
        setNewJournalKey(n => n + 1);
        setTodayFocusMode(null); setSimpleView(false); setJournalSubView('entries'); setView('journal');
      } else if (door.id === 'gentle-step') {
        setTodayFocusMode(null); setSimpleView(true); setView('today');
      } else if (door.id === 'talk-brief') {
        setTodayFocusMode(null); setSimpleView(false); setView('chat');
      } else if (door.id === 'forge-thought') {
        setTodayFocusMode(null); setSimpleView(false); setJournalSubView('thoughts'); setView('journal');
      } else if (door.id === 'open-thought' && door.targetId) {
        setTodayFocusMode(null); openThoughtInShell(door.targetId);
      } else if (door.id === 'new-plan') {
        setTodayFocusMode(null); setSimpleView(false); setPlansSubView('plans'); setView('plans'); setNewPlanKey((n) => n + 1);
      } else if (door.id === 'open-plan' && door.targetId) {
        setTodayFocusMode(null); setSelectedPlanId(door.targetId); setSimpleView(false); setPlansSubView('plans'); setView('plans');
      } else if (door.id === 'draw-entity') {
        setTodayFocusMode(null); setSimpleView(false); setSettingsTab('entities'); setView('settings');
      } else if (door.id === 'create-habit') {
        setTodayFocusMode(null); setSimpleView(false); setHabitsSubView('trees'); setView('habits'); setNewTreeKey((n) => n + 1);
      } else if (door.id === 'open-training') {
        setTodayFocusMode(null); setSimpleView(false); setHabitsSubView('training'); setView('habits');
      } else if (door.id === 'focus-habits') {
        setSimpleView(false); setTodayFocusMode('habits'); setView('today');
      } else if (door.id === 'focus-plans') {
        setSimpleView(false); setTodayFocusMode('plans'); setView('today');
      } else if (door.id === 'focus-tasks') {
        setSimpleView(false); setTodayFocusMode('tasks'); setView('today');
      } else {
        setTodayFocusMode(null); setSimpleView(false); setView('today');
      }
    },
    [openThoughtInShell, setView],
  );

  const labArrival = useArrivalController({
    signals: labSignals,
    ready: true,
    frequency: 'manual',
    aiEnrich: false,
    onExecuteDoor: executeLabDoor,
  });

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('arrival') === '1') {
      labArrival.openArrival();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const activeTrees = useMemo(() => habits.filter((h) => !h.paused).map((h) => ({ id: h.id, label: h.label, dotColor: color(h, 'full') })), [habits]);
  const planItems = useMemo(() => labPlans.list.map((p) => ({
    id: p.id,
    label: p.title,
    dotColor: p.followTheme ? 'var(--accent)' : `oklch(0.68 0.14 ${p.hue})`,
    dueToday: Boolean(getPlanAttention(p, today)?.isDueToday),
  })), [labPlans.list, today]);

  const devControls = (
    <>
      <a className="text-[11px] text-[var(--ink-faint)] hover:text-[var(--ink)]" href="/dev/ui?access=1">Acceso</a>
      <button
        type="button"
        aria-label="Abrir El Umbral"
        aria-pressed={labArrival.open}
        onClick={() => (labArrival.open ? labArrival.closeArrival() : labArrival.openArrival())}
        className={`!min-h-7 !min-w-0 cursor-pointer rounded-full px-2.5 text-[11px] font-medium ${
          labArrival.open ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
        }`}
      >
        Umbral
      </button>
      <button
        type="button"
        aria-label="Simular carga (Skeletons)"
        aria-pressed={simulateLoading}
        onClick={() => setSimulateLoading((v) => !v)}
        className={`!min-h-7 !min-w-0 cursor-pointer rounded-full px-2.5 text-[11px] font-medium ${
          simulateLoading ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
        }`}
      >
        Skeletons
      </button>
    </>
  );

  const sidebar: AppSidebarData = {
    view, simpleView, journalSubView, habitsSubView, trainingSection, plansSubView,
    trees: activeTrees, selectedTreeId: selectedHabitId ?? (activeTrees.length === 1 ? activeTrees[0]?.id : undefined),
    plans: planItems, selectedPlanId,
    themeOpen,
    onSelectToday: () => { setSimpleView(false); setView('today'); },
    onSelectUniversity: () => { setSimpleView(false); setView('university'); },
    onOpenSearch: () => { setSimpleView(false); navigate('chat'); },
    onSelectJournal: (sub) => {
      setSimpleView(false);
      if (sub === 'thoughts') {
        setSelectedThoughtId(null);
        window.dispatchEvent(new CustomEvent('laifos:thoughts-go-list'));
      }
      setJournalSubView(sub);
      setView('journal');
    },
    onNewJournalEntry: () => { setSimpleView(false); setJournalSubView('entries'); setView('journal'); setNewJournalKey((n) => n + 1); },
    onSelectTrees: (id) => { setSelectedHabitId(id); setSimpleView(false); setHabitsSubView('trees'); setView('habits'); },
    onNewTree: () => { setSimpleView(false); setHabitsSubView('trees'); setView('habits'); setNewTreeKey((n) => n + 1); },
    onSelectTraining: (sec) => { setSimpleView(false); setHabitsSubView('training'); setTrainingSection(sec); setView('habits'); },
    onSelectPlans: (sub, id) => { if (sub === 'plans') setSelectedPlanId(id); setSimpleView(false); setPlansSubView(sub); setView('plans'); },
    onNewPlan: () => { setSimpleView(false); setPlansSubView('plans'); setView('plans'); setNewPlanKey((n) => n + 1); },
    onToggleSimpleView: () => setSimpleView((v) => !v),
    onToggleTheme: () => setThemeOpen((o) => !o),
    onOpenSettings: () => { setSimpleView(false); setView('settings'); },
    devFooter: devControls,
  };

  const focused = useFocusedAction(labArrival.action, activeIsToday, !simpleView && view === 'journal' && journalSubView === 'entries', labArrival.finish);
  const minimal = labArrival.open || Boolean(focused);
  function finishFocus() {
    labArrival.finish();
    setSimpleView(false);
    setTodayFocusMode(null);
  }
  return (
      <VoiceNavigation.Provider value={() => { setSimpleView(false); setSettingsTab('voice'); setView('settings'); }}>
      <Album initial={new URLSearchParams(location.search).has('album') ? 'room' : undefined} data={()=>({
        plans:labPlans.list, tasks:{list:labPlans.items,write:labPlans.writeTodo},
        leaves:habits.reduce((sum,h)=>sum+leaves(h).length,0),
        entries:(journal.current?.entries ?? INITIAL_ENTRIES).map(e=>({id:e.id,title:e.title,day:e.date})),
        visit:(where,id)=>{
          setSimpleView(false);
          if(where==='moves'){setHabitsSubView('training');setView('habits')}
        if(where==='trees'){setHabitsSubView('trees');setView('habits')}
          if(where==='plans'){setSelectedPlanId(id);setPlansSubView('plans');setView('plans')}
          if(where==='journal'){
            if(id)journal.current={entries:journal.current?.entries??INITIAL_ENTRIES,selectedId:id,mobileScreen:'editor'};
            setJournalSubView('entries');setView('journal');
          }
        }
      })}>
      <UnifiedAppFrame
        sidebar={sidebar}
        minimalChrome={minimal}
        outside={
          <>
            {!simpleView && !minimal && <MobileNav view={view} setView={selectTab} sidebar={sidebar} />}
            {!simpleView && !minimal && lab.stage}
            <AppearanceStudio open={themeOpen} onClose={() => setThemeOpen(false)} />
          </>
        }
      >
        <ArrivalFocus.Provider value={focused}>
          <main className={labArrival.open ? 'relative flex flex-1 flex-col' : 'relative flex flex-1 flex-col pt-5 md:pt-7'}>
          {focused && <ExitArrivalFocus finish={finishFocus} />}
          {labArrival.open ? (
            <ArrivalThreshold
              scene={labArrival.scene}
              sceneKey={labArrival.sceneKey}
              repo={lab.repo}
              onSelectDoor={labArrival.selectDoor}
              ai={labArrival.ai}
              onSkip={() => { setTodayFocusMode(null); setSimpleView(false); labArrival.closeArrival(); }}
            />
          ) : (
          <>
          {(activeIsToday || view === 'habits') && state.writeFailed && <p role="alert">No se pudo guardar el cambio de hábitos. Vuelve a intentarlo.</p>}
          <AnimatePresence initial={false}>
            {simulateLoading ? (
              <ViewTransition key={`skeleton-${view}`} className="flex flex-1 flex-col">
                <DevSkeletonShowcase view={view} />
              </ViewTransition>
            ) : activeIsToday ? (
              <ViewTransition key="today-view" className="flex flex-1 flex-col">
                <TodayView
                  habits={habits} simpleView={simpleView} onExitSimpleView={() => setSimpleView(false)}
                  focusMode={todayFocusMode}
                  writeTodo={focused ? async item => { labPlans.writeTodo(item); return true; } : undefined}
                  onClearFocusMode={() => setTodayFocusMode(null)}
                  onOpenArrival={labArrival.openArrival}
                  onLogPositive={handleLogPositive} onLogNegative={handleLogNegative}
                  onOpenJournal={() => { setSimpleView(false); setJournalSubView('entries'); setView('journal'); }}
                  onOpenHabits={(habitId) => { if (habitId) setSelectedHabitId(habitId); setSimpleView(false); setHabitsSubView('trees'); setView('habits'); }}
                  plans={labPlans.list}
                  onOpenPlans={() => { setSimpleView(false); setPlansSubView('plans'); setView('plans'); }}
                  onOpenPlan={(id) => { setSelectedPlanId(id); setSimpleView(false); setPlansSubView('plans'); setView('plans'); }}
                  onRestartPlan={(id) => {
                    const target = labPlans.list.find((plan) => plan.id === id);
                    if (target) labPlans.save(resetLabPlan(target));
                  }}
                  suggestedThought={suggestedThought}
                  onOpenThought={(thought) => openThoughtInShell(thought.id)}
                />
              </ViewTransition>
            ) : view === 'habits' ? (
              <ViewTransition key="habits-view" className="flex flex-1 flex-col">
                {state.loadFailed ? <p role="alert">No se pudieron abrir los hábitos de prueba.</p>
                  : state.loading ? <Skeleton kind="habits" /> : (
                    <HabitsView
                      habits={habits} initialHabitId={selectedHabitId} onSelectHabit={setSelectedHabitId}
                      createRequestKey={newTreeKey} ai={DEMO_HABIT_ROOT_AI}
                      subView={habitsSubView} onSubViewChange={setHabitsSubView}
                      trainingSection={trainingSection} onTrainingSectionChange={setTrainingSection}
                      trainingStore={labTraining} trainingAi={DEMO_TRAINING_AI}
                      incomingShare={incomingShare} onClearIncomingShare={() => setIncomingShare(null)}
                      onSimulateShare={() => setIncomingShare({ url: 'https://www.youtube.com/shorts/IODxDxX7oi4', platform: 'youtube', title: 'Progresión escapular', rawText: 'https://www.youtube.com/shorts/IODxDxX7oi4' })}
                      onAddHabit={handleAddHabit} onUpdateHabit={handleUpdateHabit} onDeleteHabit={handleDeleteHabit} onRecord={recordHabit}
                    />
                  )}
              </ViewTransition>
            ) : view === 'journal' ? (
              <ViewTransition key="journal-view" className="flex flex-1 flex-col">
                <JournalEditor
                  session={journal}
                  dark={dark}
                  subView={journalSubView}
                  onSubViewChange={setJournalSubView}
                  selectedThoughtId={selectedThoughtId}
                  onSelectThoughtId={setSelectedThoughtId}
                  thoughtsState={demoThoughts}
                  createEntryRequestKey={newJournalKey}
                  onContinueInChat={handleContinueJournalInChat}
                />
              </ViewTransition>
            ) : view === 'plans' ? (
              <ViewTransition key="plans-view" className="flex w-full flex-1 flex-col">
                <LabPlansView state={labPlans} courses={labCourses} subView={plansSubView} onSubViewChange={setPlansSubView} selectedPlanId={selectedPlanId} onSelectPlan={setSelectedPlanId} createRequestKey={newPlanKey} />
              </ViewTransition>
            ) : view === 'university' ? (
              <ViewTransition key="university-view" className="flex flex-1 flex-col">
                <UniversityView
                  dayTools={labDayTools}
                  tasks={{
                    list: labPlans.items,
                    write: async (item) => {
                      labPlans.writeTodo(item);
                      return true;
                    },
                  }}
                  onAsk={() => { setSimpleView(false); setView('chat'); }}
                />
              </ViewTransition>
            ) : view === 'chat' ? (
              <ViewTransition key="chat-view" className="mx-auto w-full max-w-2xl">
                <ChatView chat={chat} entries={journal.current?.entries} onJournal={(id) => { if (journal.current?.entries.some((e) => e.id === id)) journal.current = { ...journal.current, selectedId: id, mobileScreen: 'editor' }; setView('journal'); }} />
              </ViewTransition>
            ) : (
              <ViewTransition key="settings-view" className={lab.editing ? 'w-full' : 'mx-auto w-full max-w-5xl'}>
                {lab.editing ? lab.panel : <SettingsView entities={lab.panel} initialTab={settingsTab} />}
              </ViewTransition>
            )}
          </AnimatePresence>
          </>
          )}
        </main>
          </ArrivalFocus.Provider>
      </UnifiedAppFrame>
      </Album>
      </VoiceNavigation.Provider>
  );
}
