import { useCallback, useMemo, useState } from 'react';
import type { EntityProfile } from '@laifos/entities';
import type { JournalEntry, Plan as CorePlan, Thought, TodoItem } from '@laifos/core';
import { getTodayPlans } from '../../plans/planDates';
import { nearbyTasks, raffleCandidates } from '../../plans/taskDates';
import { showToday } from '../../habits/habitDates';
import type { Habit } from '../../habits/habits';
import { getThoughtHeadline } from '../../journal/thoughts/thoughtContent';
import { formatDurationUntil, getLiveSchedule } from '../../university/campusSchedule';
import { useNowMinutes } from '../../university/useNowMinutes';
import { local } from '../../schedule/calendar';
import { useToday } from '../../schedule/useToday';
import { useVault } from '../../vault/VaultContext';
import { useVaultAi } from '../../vault/useVaultAi';
import type { useDayTools } from '../useDayTools';
import type { ShortBlock } from '../useShortBlock';
import { formatLocalDateKey } from './arrivalStorage';
import { useArrivalController } from './useArrivalController';
import type { ArrivalDoor, ArrivalSignals, TodayFocusMode } from './types';

export interface VaultArrivalDeps {
  entities: readonly EntityProfile[];
  entries: readonly JournalEntry[];
  todos: readonly TodoItem[];
  plans: readonly CorePlan[];
  habits: readonly Habit[];
  trainingCount: number;
  dayTools: ReturnType<typeof useDayTools>;
  timer: ShortBlock;
  phrase: string | null;
  rescueThought: Thought | null;
  suggestedThought: Thought | null;
  suppressAutoOpen: boolean;
  onWriteToday: () => void;
  onNewJournal: () => void;
  onGentleMode: () => void;
  onAskAssistant: (text: string) => void;
  onOpenThoughts: () => void;
  onOpenThought: (id: string) => void;
  onNewPlan: () => void;
  onOpenPlan: (id: string) => void;
  onOpenEntities: () => void;
  onNewHabit: () => void;
  onOpenUniversity: () => void;
  onOpenTraining: () => void;
  onFocusToday: (mode: TodayFocusMode, openRaffle?: boolean) => void;
}

export function useVaultArrival(deps: VaultArrivalDeps) {
  const vault = useVault();
  const { hasConfiguredModel, runChat } = useVaultAi();
  const today = useToday();
  const nowMinutes = useNowMinutes();
  const [focusMode, setFocusMode] = useState<TodayFocusMode>(null);
  const [raffleRequestKey, setRaffleRequestKey] = useState(0);

  const signals = useMemo<ArrivalSignals>(() => {
    const now = new Date();
    const dateStr = local(today).toDateString();
    const hasJournalToday = deps.entries.some(
      (entry) => !entry.deletedAt && formatLocalDateKey(new Date(entry.createdAt)) === today,
    );
    const nearby = nearbyTasks(deps.todos, today);
    const topTask = deps.timer.block ? undefined : nearby[0]?.item;
    const canRaffle = raffleCandidates(deps.todos, today).length >= 2;
    const duePlan = getTodayPlans(deps.plans, today)[0];
    const pendingHabit = deps.habits.find(
      (habit) =>
        showToday(habit, today) &&
        habit.kind !== 'negative' &&
        !habit.log[dateStr]?.some((mark) => mark !== 'neg'),
    );
    const live = getLiveSchedule(
      deps.dayTools.data?.campus?.classes ?? [],
      today,
      nowMinutes,
      deps.dayTools.data?.term,
    );
    const activeSlot = live.current?.slot ?? live.nextToday?.slot;
    const nextClass = activeSlot
      ? {
          title: activeSlot.title,
          when: live.current
            ? 'Ahora en curso'
            : live.nextToday
              ? `En ${formatDurationUntil(live.nextToday.startsInMinutes)}`
              : activeSlot.start,
        }
      : undefined;

    return {
      now,
      entities: deps.entities,
      hasJournalToday,
      nearbyTask: topTask
        ? { id: topTask.id, text: topTask.text, minutes: topTask.blockMinutes }
        : undefined,
      pendingCount: nearby.length,
      canRaffle,
      duePlan: duePlan
        ? { id: duePlan.id, title: duePlan.title, nextStep: duePlan.nextStep }
        : undefined,
      pendingHabit: pendingHabit
        ? {
            id: pendingHabit.id,
            label: pendingHabit.label,
            minimalDefinition: pendingHabit.minimalDefinition,
          }
        : undefined,
      hasHabits: deps.habits.length > 0,
      hasPlans: deps.plans.length > 0,
      hasTrainingRoutines: deps.trainingCount > 0,
      nextClass,
      rescueThought: deps.rescueThought
        ? { id: deps.rescueThought.id, headline: getThoughtHeadline(deps.rescueThought, 48) }
        : undefined,
      suggestedThought: deps.suggestedThought
        ? { id: deps.suggestedThought.id, headline: getThoughtHeadline(deps.suggestedThought, 48) }
        : undefined,
      phrase: deps.phrase,
    };
  }, [
    today,
    nowMinutes,
    deps.entities,
    deps.entries,
    deps.todos,
    deps.timer.block,
    deps.plans,
    deps.habits,
    deps.trainingCount,
    deps.dayTools.data,
    deps.rescueThought,
    deps.suggestedThought,
    deps.phrase,
  ]);

  const executeDoor = useCallback(
    (door: ArrivalDoor) => {
      switch (door.id) {
        case 'write-today':
          setFocusMode(null);
          deps.onWriteToday();
          break;
        case 'write-free':
          setFocusMode(null);
          deps.onNewJournal();
          break;
        case 'gentle-step':
          setFocusMode(null);
          deps.onGentleMode();
          break;
        case 'talk-brief':
          setFocusMode(null);
          deps.onAskAssistant(
            'Hoy vengo con poca energía y solo quiero conversar un momento sin agobiarme.',
          );
          break;
        case 'forge-thought':
          setFocusMode(null);
          deps.onOpenThoughts();
          break;
        case 'open-thought':
          setFocusMode(null);
          if (door.targetId) deps.onOpenThought(door.targetId);
          else deps.onOpenThoughts();
          break;
        case 'new-plan':
          setFocusMode(null);
          deps.onNewPlan();
          break;
        case 'open-plan':
          setFocusMode(null);
          if (door.targetId) deps.onOpenPlan(door.targetId);
          else setFocusMode('plans');
          break;
        case 'draw-entity':
          setFocusMode(null);
          deps.onOpenEntities();
          break;
        case 'create-habit':
          setFocusMode(null);
          deps.onNewHabit();
          break;
        case 'open-university':
          setFocusMode(null);
          deps.onOpenUniversity();
          break;
        case 'open-training':
          setFocusMode(null);
          deps.onOpenTraining();
          break;
        case 'start-block': {
          setFocusMode('tasks');
          deps.onFocusToday('tasks');
          const task = door.targetId
            ? deps.todos.find((item) => item.id === door.targetId)
            : undefined;
          void deps.timer.start(door.minutes ?? 5, task, 'off');
          break;
        }
        case 'raffle-task':
          setFocusMode('tasks');
          setRaffleRequestKey((n) => n + 1);
          deps.onFocusToday('tasks', true);
          break;
        case 'focus-tasks':
          setFocusMode('tasks');
          deps.onFocusToday('tasks');
          break;
        case 'focus-habits':
          setFocusMode('habits');
          deps.onFocusToday('habits');
          break;
        case 'focus-plans':
          setFocusMode('plans');
          deps.onFocusToday('plans');
          break;
        default:
          setFocusMode(null);
          deps.onFocusToday(null);
          break;
      }
    },
    [deps],
  );

  const controller = useArrivalController({
    signals,
    ready: vault.status === 'unlocked',
    frequency: vault.settings.arrival?.frequency ?? 'slot',
    aiEnrich: vault.settings.arrival?.aiEnrich !== false,
    suppressAutoOpen: deps.suppressAutoOpen,
    hasConfiguredModel,
    runChat,
    onExecuteDoor: executeDoor,
  });

  const clearFocusMode = useCallback(() => setFocusMode(null), []);

  return {
    ...controller,
    focusMode,
    setFocusMode,
    clearFocusMode,
    raffleRequestKey,
  };
}
