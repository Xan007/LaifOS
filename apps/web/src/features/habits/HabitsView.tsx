import { lazy, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AgentRoute } from '../chat/AgentRoute';
import { defaults, arrive } from '../../lib/motion';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { SwipeableSubTabs } from '../../components/ui/SwipeableSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { buildLinkedTrainingHabitBridge } from './linkedTrainingBridge';
import { dayKey, MAX_PINNED_IN_HOY, type Habit, type HabitDraft, type RecordAction } from './habits';
import { TrainingTree } from './TrainingTree';
import { GardenView } from './GardenView';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { HabitEditor } from './HabitEditor';
import { HabitRow } from './HabitRow';
import { HabitsMobileSheet, useHabitsTreeHeader } from './HabitsMobileSheet';
import { HabitsEmptyState, HabitsSubTabs, habitTabs, type HabitTab } from './HabitsSubTabs';
import type { HabitRootAiContext } from './rootIdeas';
import type { TrainingSidebarSection } from '../training/TrainingSidebar';
import type { SharedTrainingLink, TrainingAiContext, TrainingStore } from '../training/types';

const LazyTrainingView = lazy(() =>
  import('../training/TrainingView').then((m) => ({ default: m.TrainingView })),
);

export interface HabitsViewProps {
  habits: Habit[];
  initialHabitId?: string;
  onSelectHabit?: (id: string | undefined) => void;
  createRequestKey?: number;
  ai?: HabitRootAiContext;
  subView?: 'trees' | 'training';
  onSubViewChange?: (next: 'trees' | 'training') => void;
  trainingSection?: TrainingSidebarSection;
  onTrainingSectionChange?: (next: TrainingSidebarSection) => void;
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
  const {
    habits,
    initialHabitId,
    onSelectHabit,
    createRequestKey = 0,
    ai,
    subView = 'trees',
    onSubViewChange,
    trainingSection,
    onTrainingSectionChange,
    trainingStore,
    trainingAi,
    incomingShare,
    onClearIncomingShare,
    onSimulateShare,
    onAddHabit,
    onUpdateHabit,
    onDeleteHabit,
    onRecord,
  } = p;
  const { isDesktop } = useWorkspaceShell();
  const [selected, selectRaw] = useState<string | undefined>(initialHabitId);
  const [localSubView, setLocalSubView] = useState<'trees' | 'training'>(subView);
  const [focusWorkout, setFocusWorkout] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const select = (id: string | undefined) => {
    selectRaw(id);
    onSelectHabit?.(id);
  };

  useEffect(() => { setLocalSubView(subView); }, [subView]);
  const activeSubView = onSubViewChange ? subView : localSubView;
  const setSubView = (next: 'trees' | 'training') => {
    if (onSubViewChange) onSubViewChange(next);
    else setLocalSubView(next);
  };
  useEffect(() => {
    selectRaw(initialHabitId);
  }, [initialHabitId]);

  const [editor, setEditor] = useState<Habit | 'new' | null>(null);
  const lastCreateKey = useRef(0);
  useEffect(() => {
    if (createRequestKey !== lastCreateKey.current) {
      lastCreateKey.current = createRequestKey;
      if (createRequestKey) setEditor('new');
    }
  }, [createRequestKey]);

  const [notice, setNotice] = useState<{ text: string }>();
  const { route, current } = useContext(AgentRoute);
  const active = habits.filter((h) => !h.paused);
  const tree = active.find((h) => h.id === selected) ?? active[0];
  const garden = !tree || selected === 'garden' || (!selected && active.length >= 2);
  const linkedHabit = useMemo(
    () => buildLinkedTrainingHabitBridge({ activeHabits: active, trainingStore, onRecord }),
    [active, onRecord, trainingStore],
  );
  const linkedTree = linkedHabit ? active.find((h) => h.id === linkedHabit.id) : undefined;
  const linkedHabitWithNav = linkedHabit && linkedTree
    ? {
        ...linkedHabit,
        onOpen: () => {
          select(linkedTree.id);
          setSubView('trees');
        },
        pending: Object.keys(linkedTree.pendingReviews ?? {}).length,
      }
    : linkedHabit;

  useEffect(() => { if (route.habitId) select(route.habitId); }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    current.habitId = garden ? undefined : tree?.id;
    return () => { delete current.habitId; };
  }, [current, tree?.id, garden]);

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

  const tabs = habitTabs(Boolean(tree), Boolean(trainingStore));
  const tab = trainingStore && activeSubView === 'training' ? 'training' : garden ? 'garden' : 'tree';
  const changeTab = (next: HabitTab) => {
    if (next === 'training') return setSubView('training');
    if (activeSubView !== 'trees') setSubView('trees');
    select(next === 'tree' ? tree?.id : active.length > 1 ? undefined : 'garden');
  };

  useHabitsTreeHeader({
    enabled: activeSubView === 'trees',
    active,
    paused,
    tree: garden ? undefined : tree,
    onSelect: select,
    onEdit: setEditor,
    onTogglePin: togglePin,
    onNew: () => setEditor('new'),
  });

  return (
    <MotionConfig reducedMotion="user" transition={defaults}>
      <div className="workspace-page overflow-x-clip [&_button]:cursor-pointer">
        {tab !== 'training' && tabs.length > 1 && !focusWorkout && <HabitsSubTabs items={tabs} active={tab} onChange={changeTab} />}
        <SwipeableSubTabs
          tabs={tabs.map(item => item.id)}
          active={tab}
          onChange={changeTab}
          disabled={Boolean(tab === 'training' || tabs.length < 2 || focusWorkout || editor)}
        >
          {trainingStore && activeSubView === 'training' ? (
            <LoadSurface key="habits-training" kind="training" defer>
              <TrainingTree.Provider value={linkedTree && {
                habit: linkedTree,
                record: (action, date = dayKey()) => onRecord(linkedTree.id, date, action),
              }}>
                <LazyTrainingView
                  store={trainingStore}
                  ai={trainingAi}
                  section={trainingSection}
                  onSectionChange={onTrainingSectionChange}
                  linkedHabit={linkedHabitWithNav}
                  incomingShare={incomingShare}
                  onClearIncomingShare={onClearIncomingShare}
                  onFocusSessionChange={setFocusWorkout}
                  onSimulateShare={onSimulateShare}
                />
              </TrainingTree.Provider>
            </LoadSurface>
          ) : (
            <div className={garden ? 'mx-auto w-full max-w-5xl' : 'mx-auto w-full max-w-2xl'}>
              {tree && <div className="mx-auto mb-4 hidden max-w-sm md:flex" data-no-swipe="true">
                <SegmentedSubTabs items={tabs}
                  layoutId="garden-mode" ariaLabel="Vista de árboles" active={garden ? 'garden' : 'tree'}
                  onChange={changeTab}/>
              </div>}
              {garden && (
                <GardenView
                  habits={active}
                  trainingTemplates={trainingStore?.templates}
                  select={select}
                  record={onRecord}
                  plant={() => setEditor('new')}
                  edit={setEditor}
                />
              )}
              {tree && !garden ? (
                <HabitRow
                  key={tree.id}
                  habit={tree}
                  ai={ai}
                  trainingTemplates={trainingStore?.templates}
                  onGoToTraining={trainingStore ? () => setSubView('training') : undefined}
                  onEdit={() => setEditor(tree)}
                  trainingLink={trainingStore && {
                    linked: linkedHabit?.id === tree.id,
                    previous: linkedHabit?.label,
                    toggle: () => trainingStore.updateSettings({
                      linkedHabitId: linkedHabit?.id === tree.id ? undefined : tree.id,
                    }),
                  }}
                  onPin={() => togglePin(tree)}
                  onOpenMobileList={() => setMobileSheetOpen(true)}
                  record={(day, action) => onRecord(tree.id, day, action)}
                  update={(patch) => onUpdateHabit(tree.id, patch)}
                />
              ) : (
                !tree && paused.length > 0 && <HabitsEmptyState
                  pausedCount={paused.length}
                  onPlantNew={() => setEditor('new')}
                  onOpenMobileList={() => setMobileSheetOpen(true)}
                />
              )}
            </div>
          )}
        </SwipeableSubTabs>

        {!isDesktop && (
          <HabitsMobileSheet
            open={mobileSheetOpen}
            onClose={() => setMobileSheetOpen(false)}
            active={active}
            paused={paused}
            selectedId={tree?.id}
            onSelect={select}
            onNew={() => setEditor('new')}
            onEdit={setEditor}
            onTogglePause={togglePause}
          />
        )}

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
              index={habits.length}
              habit={editing}
              initialKind="positive"
              trainingTemplates={trainingStore?.templates}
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
