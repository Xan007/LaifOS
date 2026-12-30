import { useEffect, useMemo, useRef, useState } from 'react';
import type { TodoItem } from '@laifos/core';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { completionChange } from '../plans/taskDates';
import { useToday } from '../schedule/useToday';
import type { BlockVoiceMode } from './useBlockVoiceCoach';
import { blockPrompt, blockTasks, recentBlocks } from './blockTasks';

interface Block {
  taskId?: string;
  title: string;
  minutes: number;
  end: number;
  startedAt: number;
  voiceMode: BlockVoiceMode;
  paused?: number;
}

export function useShortBlock({ todos, writeTodo }: {
  todos: TodoItem[];
  writeTodo: (item: TodoItem) => Promise<boolean>;
}, ask: (text: string) => void) {
  const today = useToday();
  const tasks = useMemo(() => blockTasks(todos, today), [todos, today]);
  const recent = useMemo(() => recentBlocks(todos), [todos]);
  const [block, set] = useState<Block>();
  const [minimized, setMinimized] = useState(false);
  const [busy, wait] = useState(false);
  const [error, report] = useState('');
  const saving = useRef(false);
  const done = block?.end === 0;
  const task = tasks.find(item => item.id === block?.taskId);

  useEffect(() => {
    if (!block?.end || block.paused !== undefined) return;
    const timer = window.setTimeout(() => {
      set({ ...block, end: 0 });
      playCheckSoft();
      triggerHaptic('medium');
    }, Math.max(0, block.end - Date.now()));
    return () => window.clearTimeout(timer);
  }, [block]);

  async function save(item: TodoItem) {
    if (saving.current) return false;
    saving.current = true;
    wait(true);
    report('');
    try {
      if (await writeTodo(item)) return true;
    } catch { /* Keep the current choice available to retry. */ }
    finally {
      saving.current = false;
      wait(false);
    }
    report('No se guardó. Inténtalo de nuevo.');
    return false;
  }

  function dismiss() {
    if (saving.current) return;
    report('');
    setMinimized(false);
    set(undefined);
  }

  async function start(minutes: number, item?: TodoItem, voiceMode: BlockVoiceMode = 'ai') {
    if (item && !await save({ ...item, blockMinutes: minutes, updatedAt: new Date().toISOString() })) return;
    report('');
    const now = Date.now();
    setMinimized(false);
    set({
      taskId: item?.id,
      title: item?.text ?? '',
      minutes,
      startedAt: now,
      voiceMode,
      end: now + minutes * 60000,
    });
  }

  async function complete() {
    if (!task) return;
    const now = new Date().toISOString();
    if (await save({ ...task, ...completionChange(task, today, now), updatedAt: now })) {
      triggerHaptic('light');
      dismiss();
    }
  }

  return {
    block,
    tasks,
    recent,
    task,
    today,
    done,
    minimized,
    minimize: () => setMinimized(true),
    expand: () => setMinimized(false),
    busy,
    error,
    complete,
    start,
    dismiss,
    suggest: () => {
      if (!block) return;
      const remaining = block.paused ?? block.end - Date.now();
      const minutes = done ? block.minutes : Math.min(block.minutes, Math.max(1, Math.ceil(remaining / 60000)));
      ask(blockPrompt(task?.text ?? block.title, minutes, done));
    },
    stop: () => set(block?.taskId ? { ...block, end: 0, paused: undefined } : undefined),
    toggle: () => {
      if (!block || done) return;
      const now = Date.now();
      if (block.paused !== undefined) set({ ...block, end: now + block.paused, paused: undefined });
      else if (block.end > now) set({ ...block, paused: block.end - now });
    },
  };
}
export type ShortBlock = ReturnType<typeof useShortBlock>;
