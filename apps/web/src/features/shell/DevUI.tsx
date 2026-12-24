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
import { HabitsView } from '../habits/HabitsView';
import type { HabitRootAiContext } from '../habits/rootIdeas';
import { TodayView } from '../today/TodayView';
import { ChatView } from '../chat/ChatView';
import { useChat } from '../chat/hooks/useChat';
import type { JournalSession } from '../journal/types';
import { JournalEditor } from '../journal/JournalEditor';
import { LabPlansView } from '../plans/LabPlansView';
import type { JournalChatContext } from '../journal/journal';
import { useHabits } from './hooks/useHabits';
import { SettingsView } from '../settings/SettingsView';


const enterTransition = { duration: 0.14, ease: [0.22, 1, 0.36, 1] as const };
const exitTransition = { duration: 0.1, ease: [0.4, 0, 1, 1] as const };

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

const DEMO_HABIT_ROOT_AI: HabitRootAiContext = {
  hasConfiguredModel: true,
  fullAuto: false,
  modelSummary: 'Simulación local',
  runChat: async (request) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
    request.signal?.throwIfAborted();
    const isStartBridge = Boolean(request.systemPrompt?.includes('"mode":"action"'));
    const isPhase2 = Boolean(request.systemPrompt?.includes('EXACTAMENTE 2 ideas'));
    const body = request.messages[0]?.role === 'user' ? request.messages[0].content : '';
    const answerMatch = /Respuesta del usuario:\s*(.+)/i.exec(body)?.[1]?.trim() ?? '';
    const output = isStartBridge
      ? {
          mode: 'action',
          microStep: 'Levántate un momento, llena un vaso pequeño y da tres sorbos sin volver al PC todavía.',
          durationMinutes: 3,
          anchorLine: 'Tres minutos ahora para llegar con más energía y despejar la cabeza.',
        }
      : isPhase2
      ? {
          ideas: [
            {
              title: 'Ajuste de entorno',
              experimentText: answerMatch
                ? `Preparar lo mínimo desde antes para que «${answerMatch.slice(0, 40)}» pese menos.`
                : 'Dejar el primer paso visible y listo en mi espacio.',
              whyFitsContext: 'Reduce la fricción justo en el contexto que describiste.',
            },
            {
              title: 'Versión más suave',
              experimentText: 'Hacer solo 3 minutos cuando note la resistencia y darlo por válido.',
              whyFitsContext: 'Baja la exigencia en días pesados sin romper el hábito.',
            },
          ],
          suggestedContextNote: answerMatch ? answerMatch.slice(0, 120) : undefined,
        }
      : {
          question: '¿Qué parte del espacio, horario o energía te suele frenar justo antes de empezar?',
          focusAngle: 'environment',
          quickHints: ['Poco espacio', 'Llego sin energía', 'De noche me cuesta'],
        };
    return {
      content: JSON.stringify(output),
      provider: 'openai',
      model: 'demo',
      attempts: [],
      fallbackUsed: false,
    };
  },
};

export function DevUI() {
  const [dark, setDark] = useState(true);
  const { view, setView, selectTab } = useSections();
  const [simpleView, setSimpleView] = useState(false);
  const [moving, setMoving] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(undefined);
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
          <div className="flex items-center gap-6">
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

            <a className="text-xs" href="/dev/ui?access=1">Acceso</a>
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
            {activeIsToday ? (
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
