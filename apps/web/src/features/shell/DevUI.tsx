import { useLabEntities } from '../entities/LabEntities';
import { NavigationHistoryProvider } from '../../lib/navigation-history';
import { timing } from '../../lib/motion';
import { Button, IconButton } from '../../components/ui/Controls';
import { UnifiedAppFrame } from '../../components/layout/UnifiedAppFrame';
import type { AppSidebarData } from '../../components/layout/AppSidebarTypes';
import { MobileNav } from './MobileNav';
import { useSections } from './hooks/useSections';
import { ViewId } from './navigation';
import { ThemePalette } from '../theme/Palette';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import { MessageCircle, Minimize2, Palette, Settings } from 'lucide-react';
import { Skeleton } from '../../components/ui/Skeleton';
import { DevSkeletonShowcase } from './DevSkeletonShowcase';
import { HabitsView } from '../habits/HabitsView';
import { color } from '../habits/leaves';
import { DEMO_HABIT_ROOT_AI } from './devDemoAi';
import { TodayView } from '../today/TodayView';
import { ChatView } from '../chat/ChatView';
import { useChat } from '../chat/hooks/useChat';
import type { JournalSession } from '../journal/types';
import { JournalEditor } from '../journal/JournalEditor';
import { LabPlansView, useLabPlans } from '../plans/LabPlansView';
import type { PlansTabId } from '../plans/PlansHeader';
import type { JournalChatContext } from '../journal/journal';
import { useHabits } from './hooks/useHabits';
import { SettingsView } from '../settings/SettingsView';
import { DEMO_TRAINING_AI, useLabTraining } from '../training/hooks/useLabTraining';
import { useSharedTrainingLink } from '../training/hooks/useSharedTrainingLink';
import type { TrainingSidebarSection } from '../training/TrainingSidebar';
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
  const [dark, setDark] = useState(true);
  const { view, setView, selectTab } = useSections();
  const [simpleView, setSimpleView] = useState(false);
  const [simulateLoading, setSimulateLoading] = useState(false);
  const [moving, setMoving] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(undefined);
  const [habitsSubView, setHabitsSubView] = useState<'trees' | 'training'>('trees');
  const [trainingSection, setTrainingSection] = useState<TrainingSidebarSection>('routines');
  const [journalSubView, setJournalSubView] = useState<'entries' | 'thoughts' | 'map'>('entries');
  const [plansSubView, setPlansSubView] = useState<PlansTabId>('plans');
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(undefined);
  const [newTreeKey, setNewTreeKey] = useState(0);
  const [newPlanKey, setNewPlanKey] = useState(0);
  const [newJournalKey, setNewJournalKey] = useState(0);
  const [incomingShare, setIncomingShare] = useState<SharedTrainingLink | null>(null);
  const labTraining = useLabTraining();
  const labPlans = useLabPlans();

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

  const activeIsToday = simpleView || view === 'today';
  const activeTrees = useMemo(() => habits.filter((h) => !h.paused).map((h) => ({ id: h.id, label: h.label, dotColor: color(h, 'full') })), [habits]);
  const planItems = useMemo(() => labPlans.list.map((p) => ({ id: p.id, label: p.title, dotColor: p.followTheme ? 'var(--accent)' : `oklch(0.68 0.14 ${p.hue})` })), [labPlans.list]);

  const devControls = (
    <>
      <a className="hidden text-[11px] text-[var(--ink-faint)] hover:text-[var(--ink)] sm:inline" href="/dev/ui?access=1">Acceso</a>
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
    trees: activeTrees, selectedTreeId: selectedHabitId ?? activeTrees[0]?.id,
    plans: planItems, selectedPlanId: selectedPlanId ?? planItems[0]?.id,
    themeOpen,
    onSelectToday: () => { setSimpleView(false); setView('today'); },
    onOpenSearch: () => { setSimpleView(false); navigate('chat'); },
    onSelectJournal: (sub) => { setSimpleView(false); setJournalSubView(sub); setView('journal'); },
    onNewJournalEntry: () => { setSimpleView(false); setJournalSubView('entries'); setView('journal'); setNewJournalKey((n) => n + 1); },
    onSelectTrees: (id) => { if (id) setSelectedHabitId(id); setSimpleView(false); setHabitsSubView('trees'); setView('habits'); },
    onNewTree: () => { setSimpleView(false); setHabitsSubView('trees'); setView('habits'); setNewTreeKey((n) => n + 1); },
    onSelectTraining: (sec) => { setSimpleView(false); setHabitsSubView('training'); setTrainingSection(sec); setView('habits'); },
    onSelectPlans: (sub, id) => { if (id) setSelectedPlanId(id); setSimpleView(false); setPlansSubView(sub); setView('plans'); },
    onNewPlan: () => { setSimpleView(false); setPlansSubView('plans'); setView('plans'); setNewPlanKey((n) => n + 1); },
    onToggleSimpleView: () => setSimpleView((v) => !v),
    onToggleTheme: () => setThemeOpen((o) => !o),
    onOpenSettings: () => { setSimpleView(false); setView('settings'); },
    devFooter: devControls,
  };

  const mobileHeader = (
    <header className="flex h-12 items-center justify-between gap-3 border-b border-[var(--line)] sm:h-14">
      <div className="flex items-center gap-2.5">
        <Button type="button" onClick={() => { setSimpleView(false); setView('today'); }} className="cursor-pointer rounded-md text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
          LaifOS
        </Button>
        {devControls}
      </div>
      <div className="flex items-center gap-1.5">
        <IconButton type="button" aria-label="Abrir chat completo" onClick={() => { setSimpleView(false); navigate('chat'); }} className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]">
          <MessageCircle size={17} />
        </IconButton>
        <IconButton type="button" onClick={() => setSimpleView((v) => !v)} aria-label={simpleView ? 'Vista completa' : 'Despejar vista'} aria-pressed={simpleView} className={`grid size-9 place-items-center rounded-full ${simpleView ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)]'}`}>
          <Minimize2 className="h-4 w-4" />
        </IconButton>
        <IconButton type="button" onClick={() => setThemeOpen((o) => !o)} aria-label="Paleta OKLCH y tema" aria-expanded={themeOpen} className={`grid size-9 place-items-center rounded-full ${themeOpen ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)]'}`}>
          <Palette className="h-4 w-4" />
        </IconButton>
        <IconButton type="button" onClick={() => { setSimpleView(false); setView('settings'); }} aria-label="Ajustes" aria-current={view === 'settings' && !simpleView ? 'page' : undefined} className={`grid size-9 place-items-center rounded-full ${view === 'settings' && !simpleView ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)]'}`}>
          <Settings className="h-4 w-4" />
        </IconButton>
      </div>
    </header>
  );

  return (
    <NavigationHistoryProvider>
      <UnifiedAppFrame
        sidebar={sidebar}
        moving={moving}
        mobileHeader={mobileHeader}
        outside={
          <>
            {!simpleView && <MobileNav view={view} setView={selectTab} />}
            {!simpleView && lab.stage}
            <ThemePalette {...{ themeOpen, setThemeOpen, dark, setDark, moving, setMoving }} />
          </>
        }
      >
        <main className="relative flex flex-1 flex-col pt-5 md:pt-7">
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
                  onLogPositive={handleLogPositive} onLogNegative={handleLogNegative}
                  onOpenJournal={() => { setSimpleView(false); setJournalSubView('entries'); setView('journal'); }}
                  onOpenHabits={(habitId) => { if (habitId) setSelectedHabitId(habitId); setSimpleView(false); setHabitsSubView('trees'); setView('habits'); }}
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
                      onSimulateShare={() => setIncomingShare({ url: 'https://www.instagram.com/reel/C5xDemo123/', platform: 'instagram', title: 'Progresión escapular', rawText: 'https://www.instagram.com/reel/C5xDemo123/' })}
                      onAddHabit={handleAddHabit} onUpdateHabit={handleUpdateHabit} onDeleteHabit={handleDeleteHabit} onRecord={recordHabit}
                    />
                  )}
              </ViewTransition>
            ) : view === 'journal' ? (
              <ViewTransition key="journal-view" className="flex flex-1 flex-col">
                <JournalEditor session={journal} dark={dark} subView={journalSubView} onSubViewChange={setJournalSubView} createEntryRequestKey={newJournalKey} onContinueInChat={handleContinueJournalInChat} />
              </ViewTransition>
            ) : view === 'plans' ? (
              <ViewTransition key="plans-view" className="flex w-full flex-1 flex-col">
                <LabPlansView state={labPlans} subView={plansSubView} onSubViewChange={setPlansSubView} selectedPlanId={selectedPlanId} onSelectPlan={setSelectedPlanId} createRequestKey={newPlanKey} />
              </ViewTransition>
            ) : view === 'chat' ? (
              <ViewTransition key="chat-view" className="mx-auto w-full max-w-2xl">
                <ChatView chat={chat} entries={journal.current?.entries} onJournal={(id) => { if (journal.current?.entries.some((e) => e.id === id)) journal.current = { ...journal.current, selectedId: id, mobileScreen: 'editor' }; setView('journal'); }} />
              </ViewTransition>
            ) : (
              <ViewTransition key="settings-view" className={lab.editing ? 'w-full' : 'mx-auto w-full max-w-5xl'}>
                {lab.editing ? lab.panel : <SettingsView entities={lab.panel} />}
              </ViewTransition>
            )}
          </AnimatePresence>
        </main>
      </UnifiedAppFrame>
    </NavigationHistoryProvider>
  );
}
