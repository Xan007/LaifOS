import { useLabEntities } from '../entities/LabEntities';
import { NavigationHistoryProvider } from '../../lib/navigation-history';
import { timing } from '../../lib/motion';
import { Button, IconButton } from '../../components/ui/Controls';
import { MobileNav } from './MobileNav';
import { DesktopNav } from './DesktopNav';
import { useSections } from './hooks/useSections';
import { ViewId } from './navigation';
import { ThemePalette } from '../theme/Palette';
import { startTransition, useRef, useState } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import { MessageCircle, Minimize2, Palette, Settings } from 'lucide-react';
import { Skeleton } from '../../components/ui/Skeleton';
import { DevSkeletonShowcase } from './DevSkeletonShowcase';
import { HabitsView } from '../habits/HabitsView';
import { DEMO_HABIT_ROOT_AI } from './devDemoAi';
import { TodayView } from '../today/TodayView';
import { ChatView } from '../chat/ChatView';
import { useChat } from '../chat/hooks/useChat';
import type { JournalSession } from '../journal/types';
import { JournalEditor } from '../journal/JournalEditor';
import { LabPlansView } from '../plans/LabPlansView';
import type { JournalChatContext } from '../journal/journal';
import { useHabits } from './hooks/useHabits';
import { SettingsView } from '../settings/SettingsView';
import { DEMO_TRAINING_AI, useLabTraining } from '../training/hooks/useLabTraining';
import { useSharedTrainingLink } from '../training/hooks/useSharedTrainingLink';
import type { SharedTrainingLink } from '../training/types';
import { useCallback } from 'react';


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
  const [incomingShare, setIncomingShare] = useState<SharedTrainingLink | null>(null);
  const labTraining = useLabTraining();
  const onLabShare = useCallback((link: SharedTrainingLink) => {
    setIncomingShare(link);
    setSimpleView(false);
    setHabitsSubView('training');
    setView('habits');
  }, [setView]);
  useSharedTrainingLink(onLabShare);
  // Let a newer tab press interrupt an expensive editor or list mount.
  const navigate = (next: ViewId) => startTransition(() => setView(next));
  const lab = useLabEntities(view === 'settings' && !simpleView, () => {
    setSimpleView(false);
    setView('settings');
  });
  const state = useHabits();
  const {
    habits,
    recordHabit,
    handleLogPositive,
    handleLogNegative,
    handleAddHabit,
    handleUpdateHabit,
    handleDeleteHabit,
  } = state;
  const chat = useChat();
  const journal = useRef<JournalSession | null>(null);

  const handleContinueJournalInChat = (ctx: JournalChatContext) => {
    chat.start(ctx);
    setSimpleView(false);
    setView('chat');
  };

  const activeIsToday = simpleView || view === 'today';

  return (
    <NavigationHistoryProvider>
      <div className="relative min-h-svh overflow-x-clip">
      <div
        className="aura-layer"
        aria-hidden="true"
        data-moving={moving}
        style={{ animationDuration: `${timing.drift.duration}s` }}
      />

      <div className="app-frame relative z-10 mx-auto flex min-h-svh w-full max-w-5xl flex-col px-4 pb-28 sm:px-6 md:px-8 md:pb-12">
        {/* Header */}
        <header className="flex h-12 items-center justify-between gap-4 border-b border-[var(--line)] sm:h-14">
          <div className="flex items-center gap-3 sm:gap-6">
            <Button
              type="button"
              onClick={() => {
                setSimpleView(false);
                setView('today');
              }}
              className="cursor-pointer rounded-md text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] outline-none focus-visible:underline focus-visible:underline-offset-4"
            >
              LaifOS
            </Button>

            <a className="hidden text-xs sm:inline" href="/dev/ui?access=1">Acceso</a>
            <button
              type="button"
              aria-label="Simular carga (Skeletons)"
              aria-pressed={simulateLoading}
              onClick={() => setSimulateLoading((v) => !v)}
              className={`!min-h-8 !min-w-0 cursor-pointer rounded-full px-2.5 text-[11px] font-medium ${
                simulateLoading ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
              }`}
            >
              Skeletons
            </button>
            {!simpleView && <DesktopNav view={view} navigate={navigate} />}
          </div>

          <div className="flex items-center gap-2">
            <IconButton type="button" aria-label="Abrir chat completo" title="Abrir chat completo"
              className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
              onClick={() => { setSimpleView(false); navigate('chat'); }}>
              <MessageCircle size={17} />
            </IconButton>
            <IconButton
              type="button"
              onClick={() => setSimpleView((v) => !v)}
              title={simpleView ? 'Vista completa' : 'Despejar vista'}
              aria-label={simpleView ? 'Vista completa' : 'Despejar vista'}
              aria-pressed={simpleView}
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
                simpleView
                  ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              <Minimize2 className="hover-contract h-4 w-4" />
            </IconButton>

            <IconButton
              type="button"
              onClick={() => setThemeOpen((o) => !o)}
              title="Paleta y tema"
              aria-label="Paleta OKLCH y tema"
              aria-expanded={themeOpen}
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
                themeOpen
                  ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              <Palette className="hover-palette h-4 w-4" />
            </IconButton>

            <IconButton
              type="button"
              onClick={() => {
                setSimpleView(false);
                setView('settings');
              }}
              title="Ajustes"
              aria-label="Ajustes"
              aria-current={view === 'settings' && !simpleView ? 'page' : undefined}
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
                view === 'settings' && !simpleView
                  ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                  : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              <Settings className="hover-gear h-4 w-4" />
            </IconButton>
          </div>
        </header>

        {/* Main canvas */}
        <main className="relative flex flex-1 flex-col pt-6 md:pt-8">
          {(activeIsToday || view === 'habits') && state.writeFailed && <p role="alert">No se pudo guardar el cambio de hábitos. Vuelve a intentarlo.</p>}
          <AnimatePresence initial={false}>
            {simulateLoading ? (
              <ViewTransition key={`skeleton-${view}`} className="flex flex-1 flex-col">
                <DevSkeletonShowcase view={view} />
              </ViewTransition>
            ) : activeIsToday ? (
              <ViewTransition key="today-view" className="flex flex-1 flex-col">
                <TodayView
                  habits={habits}
                  simpleView={simpleView}
                  onLogPositive={handleLogPositive}
                  onLogNegative={handleLogNegative}
                  onOpenJournal={() => {
                    setSimpleView(false);
                    setView('journal');
                  }}
                  onOpenHabits={(habitId) => {
                    if (habitId) setSelectedHabitId(habitId);
                    setSimpleView(false);
                    setView('habits');
                  }}
                />
              </ViewTransition>
            ) : view === 'habits' ? (
              <ViewTransition key="habits-view" className="flex flex-1 flex-col">
                {state.loadFailed ? <p role="alert">No se pudieron abrir los hábitos de prueba.</p>
                  : state.loading ? <Skeleton kind="habits" /> : <HabitsView
                      habits={habits}
                      initialHabitId={selectedHabitId}
                      ai={DEMO_HABIT_ROOT_AI}
                      subView={habitsSubView}
                      onSubViewChange={setHabitsSubView}
                      trainingStore={labTraining}
                      trainingAi={DEMO_TRAINING_AI}
                      incomingShare={incomingShare}
                      onClearIncomingShare={() => setIncomingShare(null)}
                      onSimulateShare={() =>
                        setIncomingShare({
                          url: 'https://www.instagram.com/reel/C5xDemo123/',
                          platform: 'instagram',
                          title: 'Progresión escapular',
                          rawText: 'https://www.instagram.com/reel/C5xDemo123/',
                        })
                      }
                      onAddHabit={handleAddHabit}
                      onUpdateHabit={handleUpdateHabit}
                      onDeleteHabit={handleDeleteHabit}
                      onRecord={recordHabit}
                    />}
              </ViewTransition>
            ) : view === 'journal' ? (
              <ViewTransition key="journal-view" className="flex flex-1 flex-col">
                <JournalEditor session={journal} dark={dark} onContinueInChat={handleContinueJournalInChat} />
              </ViewTransition>
            ) : view === 'plans' ? (
              <ViewTransition key="plans-view" className="flex flex-1 flex-col w-full">
                <LabPlansView />
              </ViewTransition>
            ) : view === 'chat' ? (
              <ViewTransition key="chat-view" className="mx-auto w-full max-w-2xl">
                <ChatView
                  chat={chat}
                  entries={journal.current?.entries}
                  onJournal={(id) => {
                    if (journal.current?.entries.some((entry) => entry.id === id)) {
                      journal.current = { ...journal.current, selectedId: id, mobileScreen: 'editor' };
                    }
                    setView('journal');
                  }}
                />
              </ViewTransition>
            ) : (
              <ViewTransition
                key="settings-view"
                className={lab.editing ? 'w-full' : 'mx-auto w-full max-w-5xl'}
              >
                {lab.editing ? lab.panel : <SettingsView entities={lab.panel} />}
              </ViewTransition>
            )}
          </AnimatePresence>
        </main>
      </div>

      {/* Floating matte bottom dock (mobile < 768px) */}
      {!simpleView && <MobileNav view={view} setView={selectTab} />}

      {!simpleView && lab.stage}
      <ThemePalette {...{ themeOpen, setThemeOpen, dark, setDark, moving, setMoving }} />
      </div>
    </NavigationHistoryProvider>
  );
}
