import { useEffect, useMemo, useRef, useState } from 'react';
import type { TodoItem } from '@laifos/core';
import { playCheckSoft, playWheelLand, playWheelTick, triggerHaptic } from '../../../lib/sound-haptics';
import { raffleCandidates } from '../taskDates';

function buildSteps(pool: readonly TodoItem[], winner: TodoItem): TodoItem[] {
  if (pool.length <= 1) return [winner];
  const count = Math.min(14, Math.max(8, pool.length * 2));
  const steps: TodoItem[] = [];
  for (let i = 0; i < count - 1; i += 1) {
    const prev = steps[i - 1];
    const avoidWinner = i === count - 2;
    const choices = pool.filter(
      (item) => item.id !== prev?.id && (!avoidWinner || item.id !== winner.id),
    );
    const source = choices.length ? choices : pool;
    steps.push(source[Math.floor(Math.random() * source.length)]!);
  }
  steps.push(winner);
  return steps;
}

export function useTaskRaffle(
  todos: readonly TodoItem[],
  today: string,
  reduced: boolean | null,
  onComplete?: (item: TodoItem) => void | Promise<unknown>,
) {
  const candidates = useMemo(() => raffleCandidates(todos, today), [todos, today]);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(
    () => new Set(candidates.filter((c) => !c.defaultIncluded).map((c) => c.item.id)),
  );
  const [spinning, setSpinning] = useState(false);
  const [preview, setPreview] = useState<TodoItem>();
  const [winner, setWinner] = useState<TodoItem>();
  const [rollId, setRollId] = useState(0);
  const [busy, setBusy] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const pool = useMemo(
    () => candidates.filter((c) => !excluded.has(c.item.id)).map((c) => c.item),
    [candidates, excluded],
  );

  const activeWinner = winner && pool.some((item) => item.id === winner.id) ? winner : undefined;
  const displayTask = spinning ? preview : activeWinner;
  const allIncluded = candidates.length > 0 && pool.length === candidates.length;

  function stopSpin() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSpin();
    };
  }, []);

  function toggleItem(id: string) {
    if (spinning) return;
    triggerHaptic('selection');
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (spinning) return;
    triggerHaptic('selection');
    setExcluded(allIncluded ? new Set(candidates.map((c) => c.item.id)) : new Set());
    if (allIncluded) setWinner(undefined);
  }

  function draw() {
    if (!pool.length || busy) return;
    stopSpin();
    const others = pool.length > 1 && activeWinner ? pool.filter((t) => t.id !== activeWinner.id) : pool;
    const chosen = others[Math.floor(Math.random() * others.length)]!;
    const nextRoll = rollId + 1;
    setRollId(nextRoll);

    if (reduced || pool.length === 1) {
      setSpinning(false);
      setPreview(chosen);
      setWinner(chosen);
      playWheelLand(true);
      triggerHaptic('medium');
      return;
    }

    const sequence = buildSteps(pool, chosen);
    setSpinning(true);
    setWinner(undefined);

    let index = 0;
    const tick = () => {
      if (!mountedRef.current) return;
      const current = sequence[index]!;
      const progress = index / Math.max(1, sequence.length - 1);
      setPreview(current);

      if (index >= sequence.length - 1) {
        timerRef.current = null;
        setSpinning(false);
        setWinner(chosen);
        playWheelLand(true);
        triggerHaptic('medium');
        return;
      }

      playWheelTick(progress);
      triggerHaptic('selection');
      index += 1;
      const delay = Math.round(52 + progress * progress * 175);
      timerRef.current = window.setTimeout(tick, delay);
    };
    tick();
  }

  async function markDone(item: TodoItem) {
    if (!onComplete || busy) return;
    setBusy(true);
    try {
      playCheckSoft();
      triggerHaptic('light');
      await onComplete(item);
      setWinner(undefined);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  return {
    candidates,
    excluded,
    pool,
    spinning,
    activeWinner,
    displayTask,
    rollId,
    busy,
    allIncluded,
    toggleItem,
    toggleAll,
    draw,
    markDone,
  };
}
