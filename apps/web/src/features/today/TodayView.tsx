import { useArrivalFocus } from './arrival/ArrivalFocus';
import { useTodayEntrance } from './useTodayEntrance';
import { DayPlans } from './DayPlans';
import { DayTasks } from './DayTasks';
import '@fontsource/newsreader/latin-500.css';
import './today.css';
import { DayTools } from './DayTools';
import { BlockControl } from './BlockControl';
import type { ShortBlock } from './useShortBlock';
import type { useDayTools } from './useDayTools';
import { MorningInvite } from './Morning';
import { MorningContext } from './hooks/useMorning';
import { useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, Leaf, PenLine, UserRound, UsersRound } from 'lucide-react';
import type { TodayFocusMode } from './arrival/types';
import type { Plan as CorePlan, Thought, TodoItem } from '@laifos/core';
import type { Plan as UiPlan } from '../plans/types';
import { MotionButton } from '../../components/ui/Controls';
import { hover, springs, timing } from '../../lib/motion';
import { showToday } from '../habits/habitDates';
import { Bloom } from '../../components/ui/Completion';
import { color } from '../habits/leaves';
import { local } from '../schedule/calendar';
import { useToday } from '../schedule/useToday';
import { type Habit, type RecordAction, MAX_PINNED_IN_HOY } from '../habits/habits';
import { HabitTreeQuickModal } from './HabitTreeQuickModal';
import type { LeafKind } from './LeafChoices';
import { QuickTodo } from './QuickTodo';
import { PinnedHabits } from './PinnedHabits';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { getThoughtHeadline } from '../journal/thoughts/thoughtContent';
import { TODAY_PHRASE, SELF_LIMIT, OTHERS_LIMIT } from './mocks/today';

interface TodayViewProps {
  habits: Habit[];
  simpleView: boolean;
  onExitSimpleView?: () => void;
  onLogPositive: (habitId: string, action?: RecordAction) => void;
  onLogNegative: (habitId: string) => void;
  onOpenJournal: () => void;
  onCreateHabit?: () => void;
  writeTodo?: React.ComponentProps<typeof QuickTodo>['write'];
  onOpenHabits: (habitId?: string) => void;
  /** Optional real-vault overrides (omitted in /dev/ui to preserve mocks). */
  timer?: ShortBlock;
  todos?: readonly TodoItem[];
  courses?: readonly string[];
  plans?: readonly (CorePlan | UiPlan)[];
  dayTools?: ReturnType<typeof useDayTools>;
  onOpenUniversity?: () => void;
  onOpenPending?: () => void;
  onOpenPlans?: () => void;
  onOpenPlan?: (planId: string) => void;
  onRestartPlan?: (planId: string) => void | Promise<unknown>;
  phrase?: string | null;
  selfLimit?: string | null;
  othersLimit?: string | null;
  isVaultMode?: boolean;
  rescueThought?: Thought | null;
  suggestedThought?: Thought | null;
  onOpenThought?: (thought: Thought) => void;
  focusMode?: TodayFocusMode;
  onClearFocusMode?: () => void;
  onOpenArrival?: () => void;
  raffleRequestKey?: number;
}

function formatTodayLabel(date: Date): string {
  const raw = new Intl.DateTimeFormat('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function TodayView({
  habits, simpleView, onExitSimpleView, onLogPositive, onLogNegative, onOpenJournal, onOpenHabits, onCreateHabit, writeTodo,
  timer, todos, courses, plans, dayTools, onOpenUniversity, onOpenPending, onOpenPlans, onOpenPlan, onRestartPlan,
  phrase, selfLimit, othersLimit, isVaultMode = false, rescueThought, suggestedThought, onOpenThought,
  focusMode = null, onClearFocusMode, onOpenArrival, raffleRequestKey,
}: TodayViewProps) {
  const morning = useContext(MorningContext);
  const focused = useArrivalFocus();
  const entrance = useTodayEntrance();
  const today = useToday();
  const date = local(today);
  const displayPhrase = isVaultMode ? phrase : TODAY_PHRASE;
  const limits = [
    { label: 'Conmigo', Icon: UserRound, text: isVaultMode ? selfLimit : SELF_LIMIT },
    { label: 'Con los demás', Icon: UsersRound, text: isVaultMode ? othersLimit : OTHERS_LIMIT },
  ].filter(limit => limit.text);
  const available = habits.filter(h => showToday(h, today));
  const pinnedHabits = available.filter(h => h.pinnedInHoy).slice(0, MAX_PINNED_IN_HOY);
  const [selection, setSelection] = useState<{ id: string; kind?: LeafKind } | null>(null);
  const quickHabit = habits.find(h => h.id === selection?.id);
  const openHabitTree = (habit: Habit, kind?: LeafKind) => setSelection({ id: habit.id, kind });

  const focusLabel =
    focusMode === 'tasks' ? 'Hoy (Pendientes)'
      : focusMode === 'habits' ? 'Hoy (Hábitos)'
        : focusMode === 'plans' ? 'Hoy (Planes)'
          : simpleView ? 'Hoy (Despejado)' : 'Hoy';

  useWorkspaceHeader({
    breadcrumbs: [{ id: 'today', label: focusLabel }],
    actions: (
      <>
        {onOpenArrival && (
          <MotionButton
            type="button"
            onClick={onOpenArrival}
            title="Abrir guía de entrada"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <Compass className="size-3.5" />
            Guía
          </MotionButton>
        )}
        {focusMode && !simpleView && onClearFocusMode && (
          <MotionButton
            type="button"
            onClick={onClearFocusMode}
            className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[var(--bg-inset)] px-3 text-sm font-medium text-[var(--ink)]"
          >
            Vista completa
          </MotionButton>
        )}
        {simpleView && onExitSimpleView && (
          <MotionButton
            type="button"
            onClick={onExitSimpleView}
            className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[var(--bg-inset)] px-3 text-sm font-medium text-[var(--ink)]"
          >
            Vista completa
          </MotionButton>
        )}
        <MotionButton
          type="button"
          whileHover={hover.action}
          transition={springs.snappy}
          onClick={onOpenJournal}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-92"
        >
          <PenLine className="hover-write size-3.5" />
          Escribir hoy
        </MotionButton>
      </>
    ),
  });

  if (focused) {
    const habit = available.find(item => item.id === focused.targetId);
    return (
      <div className="mx-auto mt-[15svh] w-full max-w-lg">
        {focused.id === 'focus-tasks' && writeTodo ? (
          <QuickTodo focused write={writeTodo} />
        ) : focused.id === 'start-block' ? (
          timer?.block ? (
            <BlockControl timer={timer} />
          ) : timer?.busy ? (
            <p role="status" className="text-center text-sm text-[var(--ink-soft)]">Preparando el bloque…</p>
          ) : timer?.error ? (
            <p role="alert" className="text-center text-sm text-[var(--danger)]">{timer.error}</p>
          ) : (
            <p role="status" className="arrival-headline text-center">Bloque cerrado.</p>
          )
        ) : habit ? (
          <QuietStep pin habits={[habit]} date={date.toDateString()} record={onLogPositive}
            inspect={item => onLogPositive(item.id, { leaf: 'minimal' })} />
        ) : (
          <p className="arrival-headline text-center">{displayPhrase || 'Tómate un momento.'}</p>
        )}
      </div>
    );
  }

  return (
    <div ref={entrance} className="workspace-page today-page mx-auto max-w-[960px]">
      <header className="workspace-header">
        <h1 className="workspace-title">
          <time dateTime={today}>{formatTodayLabel(date)}</time>
        </h1>
        <div className="flex shrink-0 items-center gap-1 md:!hidden">
          {onOpenArrival && (
            <MotionButton
              type="button"
              onClick={onOpenArrival}
              aria-label="Abrir guía de entrada"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
            >
              <Compass className="size-[18px]" />
              <span className="hidden min-[480px]:inline">Guía</span>
            </MotionButton>
          )}
          <MotionButton
            type="button"
            whileHover={hover.action}
            transition={springs.snappy}
            onClick={onOpenJournal}
            className="workspace-action rounded-full bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92"
          >
            <PenLine className="hover-write size-4" />
            Escribir<span className="sr-only"> hoy</span>
          </MotionButton>
        </div>
      </header>
      {!focusMode && morning?.inWindow && (morning.visible || morning.loading || (!morning.day && morning.error)) ? (
        <MorningInvite habits={habits} phrase={phrase} campus={dayTools?.data?.campus} term={dayTools?.data?.term} />
      ) : !focusMode && (displayPhrase || limits.length > 0) && (
        <section className="day-anchor" aria-label="Frase y límites de hoy">
          {displayPhrase && <blockquote className="day-phrase">
            <span aria-hidden className="day-quote">“</span>
            <p className="wrap-anywhere whitespace-pre-wrap">{displayPhrase}</p>
          </blockquote>}
          {limits.length > 0 && <dl className="day-limits">
            {limits.map(({ label, text, Icon }) => <div key={label}>
              <dt className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]"><Icon size={14} />{label}</dt>
              <dd className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{text}</dd>
            </div>)}
          </dl>}
        </section>
      )}
      {focusMode && !simpleView ? (
        <motion.div
          key={`today-focus-${focusMode}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={timing.quick}
          className="mx-auto mt-5 w-full max-w-2xl space-y-5"
        >
          {focusMode === 'tasks' && (
            timer ? (
              <DayTasks
                timer={timer}
                todos={todos}
                courses={courses}
                write={writeTodo}
                open={onOpenPending}
                autoOpenRaffle={raffleRequestKey}
              />
            ) : writeTodo ? (
              <QuickTodo write={writeTodo} courses={courses} />
            ) : null
          )}
          {focusMode === 'habits' && (
            <PinnedHabits
              pinnedHabits={pinnedHabits.length > 0 ? pinnedHabits : available.slice(0, 3)}
              onCreateHabit={!habits.length ? onCreateHabit : undefined}
              onLogPositive={onLogPositive}
              onLogNegative={onLogNegative}
              onOpenHabits={onOpenHabits}
              onInspectHabit={openHabitTree}
            />
          )}
          {focusMode === 'plans' && plans && plans.length > 0 && (
            <DayPlans
              plans={plans}
              today={today}
              onOpenPlans={onOpenPlans}
              onOpenPlan={onOpenPlan}
              onRestartPlan={onRestartPlan}
            />
          )}
          {onClearFocusMode && (
            <div className="border-t border-[var(--line)] pt-4">
              <MotionButton
                type="button"
                onClick={onClearFocusMode}
                className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[var(--bg-inset)] px-3.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Mostrar todo en Hoy
              </MotionButton>
            </div>
          )}
        </motion.div>
      ) : (
      <>
      {writeTodo && (!timer || simpleView) && <QuickTodo write={writeTodo} courses={courses} />}
      {simpleView && timer?.block && <BlockControl timer={timer} />}
      <div className={timer && !simpleView ? 'day-columns' : 'mt-4'}>
        {timer && !simpleView && <DayTools today={today} dayTools={dayTools} onOpenUniversity={onOpenUniversity} />}
        <div data-today-list="" className="min-w-0">
        {timer && !simpleView && <DayTasks timer={timer} todos={todos} courses={courses} write={writeTodo} open={onOpenPending} autoOpenRaffle={raffleRequestKey} />}
        {!simpleView && plans && plans.length > 0 && (
          <DayPlans
            plans={plans}
            today={today}
            onOpenPlans={onOpenPlans}
            onOpenPlan={onOpenPlan}
            onRestartPlan={onRestartPlan}
          />
        )}
        <AnimatePresence mode="popLayout" initial={false}>
        {simpleView ? (
          <motion.div
            key="today-simple"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: timing.leave }}
            transition={timing.quick}
            className="space-y-6"
          >
            <QuietStep key={today} habits={[...pinnedHabits, ...available]} date={date.toDateString()} record={onLogPositive} inspect={openHabitTree} />
            {rescueThought && onOpenThought && (
              <p className="text-sm text-[var(--ink-soft)]">
                Algo que te dejaste escrito:{' '}
                <button
                  type="button"
                  onClick={() => onOpenThought(rescueThought)}
                  className="cursor-pointer font-medium text-[var(--accent)] hover:underline"
                >
                  {getThoughtHeadline(rescueThought, 64)}
                </button>
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="today-full"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: timing.leave }}
            transition={timing.quick}
          >
            <PinnedHabits
              pinnedHabits={pinnedHabits}
              onCreateHabit={!habits.length ? onCreateHabit : undefined}
              onLogPositive={onLogPositive}
              onLogNegative={onLogNegative}
              onOpenHabits={onOpenHabits}
              onInspectHabit={openHabitTree}
            />
            {suggestedThought && onOpenThought && (
              <p className="mt-7 border-t border-[var(--line)] pt-5 text-sm text-[var(--ink-soft)]">
                Algo que te dejaste escrito:{' '}
                <button
                  type="button"
                  onClick={() => onOpenThought(suggestedThought)}
                  className="cursor-pointer font-medium text-[var(--accent)] hover:underline"
                >
                  {getThoughtHeadline(suggestedThought, 64)}
                </button>
              </p>
            )}
          </motion.div>
        )}
        </AnimatePresence>
        </div>
      </div>
      </>
      )}

      {quickHabit && (
        <HabitTreeQuickModal
          key={today + quickHabit.id}
          habit={quickHabit}
          initialKind={selection?.kind}
          onClose={() => setSelection(null)}
          onLog={action => onLogPositive(quickHabit.id, action)}
          onGoToTree={onOpenHabits}
        />
      )}
    </div>
  );
}

function QuietStep({ habits, date, record, inspect, pin = false }: {
  habits: Habit[];
  date: string;
  inspect: (habit: Habit, kind: LeafKind) => void;
  record: TodayViewProps['onLogPositive'];
  pin?: boolean;
}) {
  const [chosen, setChosen] = useState<string>();
  const step = habits.find(h => h.id === chosen) ?? habits.find(h =>
    h.kind !== 'negative' && !h.log[date]?.some(mark => mark !== 'neg'),
  ) ?? (pin ? habits[0] : undefined);
  if (!step) return null;
  const done = step.log[date]?.some(mark => mark !== 'neg');
  const hue = color(step, 'minimal');
  return (
    <section aria-label="Un paso" className="border-t border-[var(--line)] pt-6">
      <h2 className="font-medium wrap-anywhere">{step.label}</h2>
      {step.minimalDefinition && <p className="mt-1 text-sm wrap-anywhere">{step.minimalDefinition}</p>}
      <MotionButton
        type="button"
        onClick={() => {
          setChosen(step.id);
          if (done) record(step.id, 'undo');
          else inspect(step, 'minimal');
        }}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--bg-inset)] px-4 text-sm font-medium"
      >
        <span className="relative">
          <Leaf size={17} color={hue} fill={done ? hue : 'none'} />
          {done && <Bloom color={hue} />}
        </span>
        {done ? 'Deshacer hoja de hoy' : 'Colocar hoja mínima'}
      </MotionButton>
    </section>
  );
}
