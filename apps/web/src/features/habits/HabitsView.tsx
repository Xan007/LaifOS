import { useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ChevronDown, Leaf, Pencil, Pin, Play, Plus } from 'lucide-react';
import { AgentRoute } from '../chat/AgentRoute';
import { defaults, arrive, SPRING_TACTILE } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import { FocusWorkspaceLayout } from '../../components/layout/FocusWorkspaceLayout';
import { MAX_PINNED_IN_HOY, type Habit, type HabitDraft, type RecordAction } from './habits';
import { HabitEditor } from './HabitEditor';
import { HabitRow } from './HabitRow';
import { color, leafFor } from './leaves';
import type { HabitRootAiContext } from './rootIdeas';

export interface HabitsViewProps {
  habits: Habit[];
  initialHabitId?: string;
  ai?: HabitRootAiContext;
  onAddHabit: (draft: HabitDraft) => string | undefined;
  onUpdateHabit: (id: string, patch: Partial<Habit>) => void;
  onDeleteHabit: (id: string) => void;
  onRecord: (id: string, date: string, action: RecordAction) => void;
}

const limitHint = 'Ya hay tres en Hoy. Quita un pin para hacer espacio.';

export function HabitsView({ habits, initialHabitId, ai, onAddHabit, onUpdateHabit, onDeleteHabit, onRecord }: HabitsViewProps) {
  const [selected, select] = useState<string | undefined>(initialHabitId);
  useEffect(() => {
    if (initialHabitId) select(initialHabitId);
  }, [initialHabitId]);
  const [expanded, setExpanded] = useState(false);
  const [editor, setEditor] = useState<Habit | 'new' | null>(null);
  const [notice, setNotice] = useState<{ text: string }>();
  const { route, current } = useContext(AgentRoute);
  const active = habits.filter(h => !h.paused);
  const tree = active.find(h => h.id === selected) ?? active[0];
  useEffect(() => {
    if (route.habitId) select(route.habitId);
  }, [route]);
  useEffect(() => {
    current.habitId = tree?.id;
    return () => { delete current.habitId; };
  }, [current, tree?.id]);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const reveal = () => {
      const selected = element.querySelector('[aria-pressed="true"]');
      if (!selected || element.scrollWidth <= element.clientWidth) return;
      const { left, width } = selected.getBoundingClientRect();
      element.scrollLeft += left - element.getBoundingClientRect().left - (element.clientWidth - width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(element);
    return () => observer.disconnect();
  }, [tree?.id]);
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
        <FocusWorkspaceLayout
          storageKey="habits"
          panelLabel="Mis árboles"
          activeTitle={tree?.label}
          panel={({ closeMobile }) => (
            <div className="min-w-0 space-y-2">
              <header className="workspace-header">
                <h1 className="workspace-title hidden md:block">Mis árboles</h1>
                <Button
                  variant="primary"
                  className="workspace-action w-full md:w-auto"
                  onClick={() => {
                    closeMobile();
                    setEditor('new');
                  }}
                >
                  <Plus size={15} /> Plantar árbol
                </Button>
              </header>
              <ul ref={list} className="space-y-1">
                {active.map((habit) => {
                  const count = Object.values(habit.log).filter(leafFor).length;
                  const isActive = tree?.id === habit.id;
                  return (
                    <li key={habit.id}>
                      <Button
                        aria-pressed={isActive}
                        onClick={() => {
                          select(habit.id);
                          closeMobile();
                        }}
                        className="relative flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                      >
                        {isActive && (
                          <motion.span
                            layoutId="habit-active-indicator"
                            transition={SPRING_TACTILE}
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-2xl bg-[var(--bg-inset)]"
                          />
                        )}
                        <Leaf
                          size={18}
                          className="relative z-10 shrink-0"
                          color={color(habit, 'full')}
                          fill={count ? color(habit, 'full') : 'none'}
                        />
                        <span className="relative z-10 min-w-0 flex-1 font-medium wrap-anywhere">
                          {habit.label}
                          <span className="mt-0.5 block text-xs font-normal text-[var(--ink-soft)]">
                            {count} {count === 1 ? 'hoja' : 'hojas'}
                          </span>
                        </span>
                        {habit.pinnedInHoy && (
                          <Pin size={13} aria-label="Fijado en Hoy" className="relative z-10 shrink-0 text-[var(--ink-soft)]" />
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {!!paused.length && (
                <motion.section layout="position" className="pt-2 text-[var(--ink-soft)]">
                  <Button
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                    className="flex h-11 w-full items-center justify-between rounded-xl px-2 text-xs"
                  >
                    Pausados ({paused.length}) <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} />
                  </Button>
                  <AnimatePresence>
                    {expanded && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        {paused.map((h) => (
                          <div key={h.id} className="flex items-center gap-2">
                            <Button
                              onClick={() => {
                                closeMobile();
                                setEditor(h);
                              }}
                              className="flex min-h-11 flex-1 items-center gap-2 rounded-xl px-2 text-left wrap-anywhere"
                            >
                              {h.label}
                              <Pencil size={14} />
                            </Button>
                            <Button
                              onClick={() => {
                                togglePause(h);
                                closeMobile();
                              }}
                              className="flex h-11 items-center gap-2 rounded-xl px-2 text-xs text-[var(--accent)]"
                            >
                              <Play size={14} /> Reactivar
                            </Button>
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.section>
              )}
            </div>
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
            <section className="py-16 text-center">
              <Leaf className="mx-auto mb-4 text-[var(--accent)]" size={32} />
              <p>{paused.length ? 'Tus árboles están en pausa.' : 'Planta tu primer árbol para registrar un hábito.'}</p>
            </section>
          )}
        </FocusWorkspaceLayout>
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
