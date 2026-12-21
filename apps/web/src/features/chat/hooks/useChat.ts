import { useEffect, useState } from 'react';
import type { JournalChatContext } from '../../journal/journal';
import { Turn, Thread } from '../types';
import { example, createThread, simulate, uid } from '../mocks/conversations';

export function useChat() {
  const [threads, setThreads] = useState<Thread[]>(() => [createThread(), example]);
  const [current, setCurrent] = useState(threads[0].id);
  const active = threads.find((t) => t.id === current)!;
  const [pending, setPending] = useState<{ thread: string; turn: string; answer: string } | null>(null);
  function patch(data: Partial<Thread>) {
    setThreads((list) => list.map((t) => (t.id === current ? { ...t, ...data } : t)));
  }
  function start(context?: JournalChatContext) {
    const blank = threads.find((t) => !t.title && !t.context && !t.turns.length && !t.draft);
    if (!context && blank) {
      setCurrent(blank.id);
      return;
    }
    const next = createThread(context);
    setThreads((list) => [next, ...list]);
    setCurrent(next.id);
  }
  function remove(id: string) {
    const remaining = threads.filter((t) => t.id !== id);
    if (!remaining.length) remaining.push(createThread());
    if (pending?.thread === id) setPending(null);
    setThreads(remaining);
    if (id === current) setCurrent(remaining[0].id);
  }
  function respond(prompt: string, references: string[], retry = false) {
    if (pending || !prompt.trim()) return;
    const history = retry ? active.turns.slice(0, -1) : active.turns;
    const turn: Turn = {
      id: uid(),
      prompt: prompt.trim(),
      reply: '',
      references,
      style: active.style,
      version: retry ? (active.turns.at(-1)?.version ?? 0) + 1 : 0,
    };
    const updated = {
      ...active,
      title: active.title || turn.prompt.slice(0, 52),
      turns: [...history, turn],
      draft: retry ? active.draft : '',
    };
    setThreads((list) => [updated, ...list.filter((t) => t.id !== current)]);
    setPending({ thread: current, turn: turn.id, answer: simulate(turn, history.at(-1)) });
  }
  function stop() {
    if (!pending) return;
    setThreads((list) =>
      list.map((t) =>
        t.id !== pending.thread
          ? t
          : {
              ...t,
              turns: t.turns.map((m) => (m.id === pending.turn ? { ...m, stopped: true } : m)),
            },
      ),
    );
    setPending(null);
  }
  useEffect(() => {
    if (!pending) return;
    let end = 0;
    const timer = window.setInterval(() => {
      end += 5;
      const reply = pending.answer.slice(0, end);
      setThreads((list) =>
        list.map((t) =>
          t.id !== pending.thread
            ? t
            : { ...t, turns: t.turns.map((m) => (m.id === pending.turn ? { ...m, reply } : m)) },
        ),
      );
      if (end >= pending.answer.length) {
        clearInterval(timer);
        setPending(null);
      }
    }, 45);
    return () => clearInterval(timer);
  }, [pending]);
  return { threads, active, patch, start, remove, select: setCurrent, respond, stop, pending };
}
export type ChatSession = ReturnType<typeof useChat>;
