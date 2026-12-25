import { lazy, useContext, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AgentRoute } from '../chat/AgentRoute';
import { defaults, arrive } from '../../lib/motion';
import { FocusWorkspaceLayout } from '../../components/layout/FocusWorkspaceLayout';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { SwipeableSubTabs } from '../../components/ui/SwipeableSubTabs';
import { dayKey } from './dates';
import { MAX_PINNED_IN_HOY, type Habit, type HabitDraft, type RecordAction } from './habits';
import { HabitEditor } from './HabitEditor';
import { HabitRow } from './HabitRow';
import { HabitsSidebarPanel } from './HabitsSidebarPanel';
import { HabitsEmptyState, HabitsSubTabs } from './HabitsSubTabs';
import type { HabitRootAiContext } from './rootIdeas';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from '../training/types';

const LazyTrainingView = lazy(() =>
  import('../training/TrainingView').then((m) => ({ default: m.TrainingView })),
);

export interface HabitsViewProps {
  habits: Habit[];
  initialHabitId?: string;
  ai?: HabitRootAiContext;
  subView?: 'trees' | 'training';
  onSubViewChange?: (next: 'trees' | 'training') => void;
  trainingStore?: TrainingStore;
  trainingAi?: TrainingAiContext;
  incomingShare?: SharedTrainingLink | null;
  onClearIncomingShare?: () => void;
  onSimulateShare?: () => void;
  onAddHabit: (draft: HabitDraft) => string | undefined;
  onUpdateHabit: (id: string, patch: Partial<Habit>) => void;
  onDeleteHabit: (id: string) => void;
  onRecord: (id: string, date: string, action: RecordAction) => void;
}

const limitHint = 'Ya hay tres en Hoy. Quita un pin para hacer espacio.';

export function HabitsView(p: HabitsViewProps) {
  const { habits, initialHabitId, ai, subView = 'trees', onSubViewChange, trainingStore, trainingAi, incomingShare, onClearIncomingShare, onSimulateShare, onAddHabit, onUpdateHabit, onDeleteHabit, onRecord } = p;
  const [selected, select] = useState<string | undefined>(initialHabitId);
  const [localSubView, setLocalSubView] = useState<'trees' | 'training'>(subView);
  const [focusWorkout, setFocusWorkout] = useState(false);
  useEffect(() => {
    setLocalSubView(subView);
  }, [subView]);
  const activeSubView = onSubViewChange ? subView : localSubView;
  const setSubView = (next: 'trees' | 'training') => {
    if (onSubViewChange) onSubViewChange(next);
    else setLocalSubView(next);
  };
  useEffect(() => {
    if (initialHabitId) select(initialHabitId);
  }, [initialHabitId]);
  const [editor, setEditor] = useState<Habit | 'new' | null>(null);
  const [notice, setNotice] = useState<{ text: string }>();
  const { route, current } = useContext(AgentRoute);
  const active = habits.filter(h => !h.paused);
  const tree = active.find(h => h.id === selected) ?? active[0];
  const linkedHabit = useMemo(() => {
    const preferredId = trainingStore?.settings.linkedHabitId;
    const match = (preferredId ? active.find((h) => h.id === preferredId) : undefined)
      ?? active.find((h) => /calisten|entren|ejercicio|gym|fuerza/i.test(h.label));
    return match ? { id: match.id, label: match.label, onPlantLeaf: () => onRecord(match.id, dayKey(), 'pos') } : undefined;
  }, [active, onRecord, trainingStore?.settings.linkedHabitId]);
  useEffect(() => {
    if (route.habitId) select(route.habitId);
  }, [route]);
  useEffect(() => {
    current.habitId = tree?.id;
    return () => { delete current.habitId; };
  }, [current, tree?.id]);
  const paused = habits.filter((h) => h.paused);
  const full = active.filter((h) => h.pinnedInHoy).length >= MAX_PINNED_IN_HOY;
  const editing = editor && editor !== 'new' ? editor : undefined;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function togglePin(habit: Habit) {
    if (!habit.pinnedInHoy && full) return setNotice({ text: limitHint });
    setNotice(undefined);
    onUpdateHabit(habit.id, { pinnedInHoy: !habit.pinnedInHoy });
  }

  function togglePause(habit: Habit) {
    if (habit.paused) select(habit.id);
    const noSpace = habit.paused && full && habit.pinnedInHoy;
    onUpdateHabit(habit.id, { paused: !habit.paused, pinnedInHoy: habit.pinnedInHoy && !noSpace });
    setNotice({
      text: noSpace
        ? 'Reactivado sin fijar. Ya hay tres en Hoy.'
        : habit.paused
          ? 'Hábito reactivado'
          : 'Hábito en pausa',
    });
    setEditor(null);
  }

  return (
    <MotionConfig reducedMotion="user" transition={defaults}>
      <div className="workspace-page [&_button]:cursor-pointer">
        {trainingStore && !focusWorkout && <HabitsSubTabs active={activeSubView} onChange={setSubView} />}
        <SwipeableSubTabs
          tabs={trainingStore ? (['trees', 'training'] as const) : (['trees'] as const)}
          active={trainingStore ? activeSubView : 'trees'}
          onChange={setSubView}
          disabled={Boolean(!trainingStore || focusWorkout || editor)}
        >
        {trainingStore && activeSubView === 'training' ? (
          <LoadSurface key="habits-training" kind="training">
            <LazyTrainingView
              store={trainingStore}
              ai={trainingAi}
              linkedHabit={linkedHabit}
              incomingShare={incomingShare}
              onClearIncomingShare={onClearIncomingShare}
              onFocusSessionChange={setFocusWorkout}
              onSimulateShare={onSimulateShare}
            />
          </LoadSurface>
        ) : (
        <FocusWorkspaceLayout
          storageKey="habits"
          panelLabel="Mis árboles"
          mobilePattern="title-switcher"
          mobileSheetTitle="Mis árboles"
          panel={({ closeMobile }) => (
            <HabitsSidebarPanel
              active={active}
              paused={paused}
              selectedId={tree?.id}
              onSelect={select}
              onNew={() => setEditor('new')}
              onEdit={setEditor}
              onTogglePause={togglePause}
              closeMobile={closeMobile}
            />
          )}
        >
          {tree ? (
            <HabitRow
              key={tree.id}
              habit={tree}
              ai={ai}
              onEdit={() => setEditor(tree)}
              onPin={() => togglePin(tree)}
              record={(day, action) => onRecord(tree.id, day, action)}
              update={(patch) => onUpdateHabit(tree.id, patch)}
            />
          ) : (
            <HabitsEmptyState pausedCount={paused.length} onPlantNew={() => setEditor('new')} />
          )}
        </FocusWorkspaceLayout>
        )}
        </SwipeableSubTabs>
        <div
          role="status"
          className="pointer-events-none fixed inset-x-4 bottom-28 z-40 flex justify-center md:bottom-8"
        >
          <AnimatePresence>
            {notice && (
              <motion.p
                {...arrive(0, 8)}
                className="rounded-2xl bg-[var(--ink)] px-4 py-3 text-center text-xs text-[var(--bg-canvas)]"
              >
                {notice.text}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {editor && (
            <HabitEditor
              habit={editing}
              initialKind="positive"
              full={full && (!editing?.pinnedInHoy || editing.paused)}
              hint={limitHint}
              close={() => setEditor(null)}
              pause={() => editing && togglePause(editing)}
              remove={() => {
                if (editing) onDeleteHabit(editing.id);
                setEditor(null);
              }}
              save={(draft) => {
                if (editing) onUpdateHabit(editing.id, draft);
                else select(onAddHabit(draft));
                setEditor(null);
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
