import { useEffect, useMemo, useState } from 'react';
import type { TodoItem } from '@laifos/core';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DrawCheck } from '../../components/ui/Completion';
import { beats, springs, staggerDelay, timing, vaultEase } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { ArrowUpRight, Circle, Dices } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { completionChange, nearbyTasks, raffleCandidates } from '../plans/taskDates';
import { TodoEditSheet } from '../plans/TodoEditSheet';
import { TaskRaffleSheet } from '../plans/TaskRaffleSheet';
import { subjectHue } from '../university/campusSchedule';
import { QuickTodo } from './QuickTodo';
import { BlockControl } from './BlockControl';
import type { ShortBlock } from './useShortBlock';

const MAX_VISIBLE = 5;

export function DayTasks({ timer, todos, courses, write, open, autoOpenRaffle }: {
  timer: ShortBlock;
  todos?: readonly TodoItem[];
  courses?: readonly string[];
  write?: (item: TodoItem) => Promise<boolean>;
  open?: () => void;
  autoOpenRaffle?: number;
}) {
  const reduced = useReducedMotion();
  const [editing, setEditing] = useState<TodoItem | null>(null);
  const [raffleOpen, setRaffleOpen] = useState(false);
  useEffect(() => {
    if (autoOpenRaffle && autoOpenRaffle > 0) setRaffleOpen(true);
  }, [autoOpenRaffle]);
  const [undo, remember] = useState<TodoItem>();
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => remember(undefined), 5500);
    return () => clearTimeout(id);
  }, [undo]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [failed, report] = useState(false);

  const sourceTodos = todos ?? timer.tasks;
  const nearby = useMemo(() => nearbyTasks(sourceTodos, timer.today), [sourceTodos, timer.today]);
  const canRaffle = useMemo(
    () => raffleCandidates(sourceTodos, timer.today).length >= 2,
    [sourceTodos, timer.today],
  );
  const runningId = timer.block?.taskId;
  const filtered = nearby.filter((entry) => entry.item.id !== runningId);
  const visible = filtered.slice(0, MAX_VISIBLE);
  const extraCount = filtered.length - visible.length;

  async function toggleDone(item: TodoItem, restore = false) {
    if (!write || savingId) return;
    setSavingId(item.id);
    report(false);
    const now = new Date().toISOString();
    try {
      const next = restore ? item : { ...item, ...completionChange(item, timer.today, now) };
      if (await write({ ...next, updatedAt: now })) {
        if (!restore) playCheckSoft();
        remember(restore ? undefined : item);
        triggerHaptic('light');
      } else {
        report(true);
      }
    } catch {
      report(true);
    } finally {
      setSavingId(null);
    }
  }

  async function savePatch(item: TodoItem, patch: Partial<TodoItem>) {
    if (!write) return false;
    return write({ ...item, ...patch, updatedAt: new Date().toISOString() });
  }

  async function deleteItem(item: TodoItem) {
    if (!write) return;
    await write({ ...item, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  }

  return (
    <section aria-label="Pendientes de hoy" className="min-w-0 pb-4">
      <div className="flex items-center justify-between">
        <Button onClick={open} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-base font-semibold tracking-tight">
          Pendientes {filtered.length > 0 && <span className="text-sm text-[var(--ink-soft)]">{filtered.length}</span>}
          {open && <ArrowUpRight size={14} className="text-[var(--ink-soft)]" />}
        </Button>
      </div>

      <AnimatePresence initial={false} mode="popLayout">
        {visible.map(({ item, label, urgent }, index) => (
          <motion.div
            key={item.id}
            layout={reduced ? false : 'position'}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: reduced ? 0 : 10, transition: timing.leave }}
            transition={{
              duration: 0.2,
              delay: reduced ? 0 : staggerDelay(index, 0.032, 0.14),
              ease: vaultEase,
              layout: springs.gentle,
            }}
            className="calm-row-hover -mx-2 flex min-h-11 items-center gap-1 rounded-xl px-1.5"
          >
            <IconButton
              variant="compact"
              disabled={savingId !== null || !write}
              aria-label={'Completar ' + item.text}
              whileTap={reduced ? undefined : { scale: 0.88 }}
              className="!min-h-10 !min-w-10 shrink-0 text-[var(--ink-soft)] hover:text-[var(--accent)]"
              onClick={() => void toggleDone(item)}
            >
              <Circle size={18} strokeWidth={1.6} />
            </IconButton>

            <button
              type="button"
              disabled={!write}
              onClick={() => setEditing(item)}
              aria-label={'Editar ' + item.text}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-baseline justify-between gap-3 rounded-lg py-1.5 pr-1 text-left transition-colors hover:text-[var(--accent)]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm wrap-anywhere">{item.text}</span>
                {item.course && (
                  <span className="inline-flex max-w-full items-center gap-1.5 text-xs text-[var(--ink-soft)]">
                    <span
                      aria-hidden
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ background: `oklch(0.68 0.14 ${subjectHue(item.course)})` }}
                    />
                    <span className="truncate">{item.course}</span>
                  </span>
                )}
                {item.note && (
                  <span className="block truncate text-xs text-[var(--ink-soft)]">{item.note}</span>
                )}
              </span>
              {label && (
                <span
                  className={`shrink-0 text-xs ${
                    urgent ? 'font-medium text-[var(--accent)]' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {label}
                </span>
              )}
            </button>
          </motion.div>
        ))}

        {undo && (
          <motion.div
            key={'done-' + undo.id}
            className="flex min-h-11 items-center gap-3 text-sm text-[var(--ink-soft)]"
            initial={reduced ? false : { opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={beats.slide}
          >
            <motion.span
              className="grid size-[18px] shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"
              initial={reduced ? false : { scale: 0.6 }}
              animate={{ scale: 1 }}
              transition={springs.snappy}
            >
              <DrawCheck size={13} />
            </motion.span>
            <span role="status" className="relative truncate">
              <span className="sr-only">Completado </span>{undo.text}
              <motion.span
                aria-hidden
                className="absolute inset-x-0 top-1/2 h-px origin-left bg-current"
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ ...beats.slide, delay: 0.09 }}
              />
            </span>
            <Button
              variant="quiet"
              disabled={savingId !== null}
              aria-label={'Deshacer «' + undo.text + '»'}
              className="ml-auto shrink-0 text-[var(--accent)]"
              onClick={() => void toggleDone(undo, true)}
            >
              Deshacer
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {extraCount > 0 && open && (
        <Button variant="quiet" className="-ml-2 text-xs text-[var(--ink-soft)]" onClick={open}>
          Ver {extraCount} más
        </Button>
      )}

      {failed && <p role="alert" className="text-xs text-[var(--danger)]">No se guardó el cambio.</p>}

      <div className="today-actions -mx-2 flex flex-wrap items-center">
        {write && <QuickTodo write={write} courses={courses} />}
        <BlockControl timer={timer} />
        {canRaffle && (
          <Button
            variant="quiet"
            className="inline-flex items-center gap-1.5"
            onClick={() => setRaffleOpen(true)}
          >
            <Dices size={15} />
            Sorteo
          </Button>
        )}
      </div>

      {editing && write && (
        <TodoEditSheet
          item={editing}
          courses={courses}
          onClose={() => setEditing(null)}
          onSave={(patch) => savePatch(editing, patch)}
          onDelete={() => deleteItem(editing)}
        />
      )}

      {raffleOpen && (
        <TaskRaffleSheet
          todos={sourceTodos}
          today={timer.today}
          onClose={() => setRaffleOpen(false)}
          onStartBlock={(item) => void timer.start(item.blockMinutes ?? 5, item)}
          onComplete={write ? (item) => toggleDone(item) : undefined}
        />
      )}
    </section>
  );
}
