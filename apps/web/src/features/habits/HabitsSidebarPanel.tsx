import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Leaf, Pencil, Pin, Play, Plus } from 'lucide-react';
import { SPRING_TACTILE } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import type { Habit } from './habits';
import { color, leafFor } from './leaves';

export function HabitsSidebarPanel({
  active,
  paused,
  selectedId,
  onSelect,
  onNew,
  onEdit,
  onTogglePause,
  closeMobile,
}: {
  active: Habit[];
  paused: Habit[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onEdit: (habit: Habit) => void;
  onTogglePause: (habit: Habit) => void;
  closeMobile: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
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
  }, [selectedId]);

  return (
    <div className="min-w-0 space-y-2">
      <header className="workspace-header">
        <h1 className="workspace-title hidden md:block">Mis árboles</h1>
        <Button
          variant="primary"
          className="workspace-action w-full md:w-auto"
          onClick={() => {
            closeMobile();
            onNew();
          }}
        >
          <Plus size={15} /> Plantar árbol
        </Button>
      </header>
      <ul ref={list} className="space-y-1">
        {active.map((habit) => {
          const count = Object.values(habit.log).filter(leafFor).length;
          const isActive = selectedId === habit.id;
          return (
            <li key={habit.id}>
              <Button
                aria-pressed={isActive}
                onClick={() => {
                  onSelect(habit.id);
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
                        onEdit(h);
                      }}
                      className="flex min-h-11 flex-1 items-center gap-2 rounded-xl px-2 text-left wrap-anywhere"
                    >
                      {h.label}
                      <Pencil size={14} />
                    </Button>
                    <Button
                      onClick={() => {
                        onTogglePause(h);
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
  );
}
