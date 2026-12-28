import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Leaf, PenLine } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { MotionButton } from '../../components/ui/Controls';
import { hover, springs, timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { showToday } from '../habits/habitDates';
import { Bloom } from '../../components/ui/Completion';
import { color } from '../habits/leaves';
import { local } from '../schedule/calendar';
import { useToday } from '../schedule/useToday';
import { dayKey, type Habit, type RecordAction, MAX_PINNED_IN_HOY } from '../habits/habits';
import { HabitTreeQuickModal, type QuickLeafAdded } from './HabitTreeQuickModal';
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
  phrase?: string | null;
  selfLimit?: string | null;
  othersLimit?: string | null;
  isVaultMode?: boolean;
  rescueThought?: Thought | null;
  suggestedThought?: Thought | null;
  onOpenThought?: (thought: Thought) => void;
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
  phrase, selfLimit, othersLimit, isVaultMode = false, rescueThought, suggestedThought, onOpenThought,
}: TodayViewProps) {
  const today = useToday();
  const date = local(today);
  const displayPhrase = isVaultMode ? phrase : TODAY_PHRASE;
  const limits = [
    { label: 'Conmigo', text: isVaultMode ? selfLimit : SELF_LIMIT },
    { label: 'Con los demás', text: isVaultMode ? othersLimit : OTHERS_LIMIT },
  ].filter(limit => limit.text);
  const available = habits.filter(h => showToday(h, today));
  const pinnedHabits = available.filter(h => h.pinnedInHoy).slice(0, MAX_PINNED_IN_HOY);
  const [quickHabitId, setQuickHabitId] = useState<string | null>(null);
  const [addedLeaf, setAddedLeaf] = useState<QuickLeafAdded | null>(null);
  const quickHabit = quickHabitId ? habits.find((h) => h.id === quickHabitId) ?? null : null;

  const openHabitTree = (habit: Habit, addedKind?: 'full' | 'minimal') => {
    setQuickHabitId(habit.id);
    setAddedLeaf(addedKind ? { date: dayKey(), kind: addedKind, delay: 0.4 } : null);
  };

  const closeHabitTree = () => {
    setQuickHabitId(null);
    setAddedLeaf(null);
  };

  const handleModalLog = (action: RecordAction) => {
    if (!quickHabit) return;
    if (action === 'neg') {
      onLogNegative(quickHabit.id);
      return;
    }
    onLogPositive(quickHabit.id, action);
    if (action === 'undo') {
      setAddedLeaf(null);
    } else if (action === 'pos' || action === 'minimal') {
      setAddedLeaf({ date: dayKey(), kind: action === 'minimal' ? 'minimal' : 'full' });
    }
  };

  useWorkspaceHeader({
    breadcrumbs: [{ id: 'today', label: simpleView ? 'Hoy (Despejado)' : 'Hoy' }],
    actions: (
      <>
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
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-92"
        >
          <PenLine className="hover-write size-3.5" />
          Escribir hoy
        </MotionButton>
      </>
    ),
  });

  return (
    <div className="workspace-page mx-auto max-w-3xl">
      <header className="workspace-header">
        <h1 className="workspace-title">
          <time dateTime={today}>{formatTodayLabel(date)}</time>
        </h1>
        <MotionButton
          type="button"
          whileHover={hover.action}
          transition={springs.snappy}
          onClick={onOpenJournal}
          className="workspace-action rounded-full bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92 md:!hidden"
        >
          <PenLine className="hover-write size-4" />
          Escribir hoy
        </MotionButton>
      </header>
      {writeTodo && <QuickTodo write={writeTodo} />}
      {displayPhrase && (
        <p className="max-w-[36ch] text-[22px] leading-snug font-medium tracking-[-0.02em] text-pretty wrap-anywhere sm:text-[27px]">
          {displayPhrase}
        </p>
      )}

      {limits.length > 0 && (
        <section aria-labelledby="today-limits" className="mt-7 border-t border-[var(--line)] pt-6">
          <h2 id="today-limits" className="text-lg font-semibold tracking-tight">Mis límites</h2>
          <dl className={limits.length > 1 ? 'mt-4 grid gap-5 sm:grid-cols-2 sm:gap-9' : 'mt-4'}>
            {limits.map(({ label, text }) => (
              <div key={label}>
                <dt className="text-sm font-medium text-[var(--ink-soft)]">{label}</dt>
                <dd className="mt-1.5 leading-relaxed wrap-anywhere whitespace-pre-wrap">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="mt-8">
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
            <QuietStep key={today} habits={[...pinnedHabits, ...available]} date={date.toDateString()} record={onLogPositive} />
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

      <HabitTreeQuickModal
        open={Boolean(quickHabit)}
        habit={quickHabit}
        addedLeaf={addedLeaf}
        onClose={closeHabitTree}
        onLog={handleModalLog}
        onGoToTree={(habitId) => onOpenHabits(habitId)}
      />
    </div>
  );
}

function QuietStep({ habits, date, record }: {
  habits: Habit[];
  date: string;
  record: TodayViewProps['onLogPositive'];
}) {
  const [chosen, setChosen] = useState<string>();
  const step = habits.find(h => h.id === chosen) ?? habits.find(h =>
    h.kind !== 'negative' && !h.log[date]?.some(mark => mark !== 'neg'),
  );
  if (!step) return null;
  const done = step.log[date]?.includes('minimal');
  const hue = color(step, 'minimal');
  return (
    <section aria-label="Un paso" className="border-t border-[var(--line)] pt-6">
      <h2 className="font-medium wrap-anywhere">{step.label}</h2>
      {step.minimalDefinition && <p className="mt-1 text-sm wrap-anywhere">{step.minimalDefinition}</p>}
      <MotionButton
        type="button"
        onClick={() => {
          triggerHaptic('light');
          setChosen(step.id);
          record(step.id, done ? 'undo' : 'minimal');
        }}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--bg-inset)] px-4 text-sm font-medium"
      >
        <span className="relative">
          <Leaf size={17} color={hue} fill={done ? hue : 'none'} />
          {done && <Bloom color={hue} />}
        </span>
        {done ? 'Deshacer hoja mínima' : 'Marcar hoja mínima'}
      </MotionButton>
    </section>
  );
}
