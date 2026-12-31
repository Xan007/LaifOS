import { Skeleton } from '../../components/ui/Skeleton';
import { lazy, Suspense } from 'react';
import {
  computeProgressionSuggestions,
  type CalisthenicsExercise,
  type ProgressionSuggestion,
  type TimerPresetConfig,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import type { ActiveWorkoutScratchpad } from './activeWorkoutScratchpad';
import {
  applyProgressionToTemplate,
  buildTimerCompletionSession,
  computeSessionPrHighlights,
} from './trainingSessionHelpers';
import type { SessionPrHighlight } from './WorkoutSummaryView';
import type { TrainingStore } from './types';

const ActiveWorkoutView = lazy(() => import('./ActiveWorkoutView').then((m) => ({ default: m.ActiveWorkoutView })));
const WorkoutSummaryView = lazy(() => import('./WorkoutSummaryView').then((m) => ({ default: m.WorkoutSummaryView })));
const WorkoutTimerView = lazy(() => import('./WorkoutTimerView').then((m) => ({ default: m.WorkoutTimerView })));

export interface ActiveTimerSession {
  title: string;
  config: TimerPresetConfig;
  restored?: import('@laifos/core').TimerState;
  startedAt?: string;
  templateId?: string;
  variant: 'timer' | 'warmup' | 'mobility';
  nextTemplate?: WorkoutTemplate;
}

export interface FinishedWorkoutState {
  session: WorkoutSession;
  prs: SessionPrHighlight[];
  suggestions: ProgressionSuggestion[];
}

export interface ActiveWorkoutState {
  template: WorkoutTemplate;
  warmedUp: boolean;
  scratchpad?: ActiveWorkoutScratchpad | null;
}

export function TrainingFocusSurface({
  store,
  linkedHabit,
  activeWorkout,
  activeTimer,
  finishedState,
  onClearWorkout,
  onClearTimer,
  onClearFinished,
  onLaunchTemplate,
  onFinishSession,
  onQuickCreateExercise,
}: {
  store: TrainingStore;
  linkedHabit?: { id: string; label: string; onPlantLeaf: () => void };
  activeWorkout: ActiveWorkoutState | null;
  activeTimer: ActiveTimerSession | null;
  finishedState: FinishedWorkoutState | null;
  onClearWorkout: () => void;
  onClearTimer: () => void;
  onClearFinished: () => void;
  onLaunchTemplate: (tpl: WorkoutTemplate, warmedUp: boolean) => void;
  onFinishSession: (state: FinishedWorkoutState) => void;
  onQuickCreateExercise: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
}) {
  if (finishedState) {
    const finishedTpl = finishedState.session.templateId
      ? store.templates.find((t) => t.id === finishedState.session.templateId)
      : undefined;
    const summarySuggestions = !finishedTpl
      ? []
      : finishedState.suggestions.length > 0
        ? finishedState.suggestions
        : computeProgressionSuggestions({
            session: finishedState.session,
            template: finishedTpl,
            exercises: store.exercises,
            priorSessions: store.sessions.filter((s) => s.id !== finishedState.session.id),
          });
    return (
      <Suspense fallback={<Skeleton kind="training" />}>
        <WorkoutSummaryView
          session={finishedState.session}
          muscleMap={store.muscleMap}
          bodyModel={store.settings.bodyModel}
          linkedHabitLabel={linkedHabit?.label}
          prHighlights={finishedState.prs}
          suggestions={summarySuggestions}
          onApplySuggestion={finishedTpl ? (s) => store.saveTemplate(applyProgressionToTemplate(finishedTpl, s)) : undefined}
          onSaveFeel={(feel, note, templateName = finishedState.session.templateName) => store.saveSession({ ...finishedState.session, templateName, bodyFeelAfter: feel, note })}
          onPlantHabitLeaf={linkedHabit?.onPlantLeaf}
          onDone={onClearFinished}
        />
      </Suspense>
    );
  }

  if (activeTimer) {
    return (
      <Suspense fallback={<Skeleton kind="training" />}>
        <WorkoutTimerView
          title={activeTimer.title}
          templateId={activeTimer.templateId} nextTemplate={activeTimer.nextTemplate}
          restored={activeTimer.restored} startedAt={activeTimer.startedAt}
          config={activeTimer.config}
          variant={activeTimer.variant}
          onSkipToAction={
            activeTimer.variant === 'warmup' && activeTimer.nextTemplate
              ? () => {
                  const next = activeTimer.nextTemplate!;
                  onClearTimer();
                  onLaunchTemplate(next, false);
                }
              : undefined
          }
          onExit={onClearTimer}
          onFinish={({ startedAt, finishedAt, roundsDone }) => {
            if (activeTimer.variant === 'warmup' && activeTimer.nextTemplate) {
              const next = activeTimer.nextTemplate;
              onClearTimer();
              onLaunchTemplate(next, true);
              return;
            }
            const session = buildTimerCompletionSession({
              title: activeTimer.title,
              templateId: activeTimer.templateId,
              config: activeTimer.config,
              variant: activeTimer.variant === 'mobility' ? 'mobility' : 'timer',
              startedAt,
              finishedAt,
              roundsDone,
            });
            store.saveSession(session);
            onClearTimer();
            onFinishSession({ session, prs: [], suggestions: [] });
          }}
        />
      </Suspense>
    );
  }

  if (activeWorkout) {
    return (
      <Suspense fallback={<Skeleton kind="training" />}>
        <ActiveWorkoutView
          template={activeWorkout.template}
          exercises={store.exercises}
          sessions={store.sessions}
          warmedUp={activeWorkout.warmedUp}
          initialScratchpad={activeWorkout.scratchpad}
          onQuickCreateExercise={onQuickCreateExercise}
          onCancel={onClearWorkout}
          onComplete={(session) => {
            const prs = computeSessionPrHighlights(session, store.exercises, store.sessions);
            const tpl = session.templateId ? store.templates.find((t) => t.id === session.templateId) : undefined;
            const suggestions = computeProgressionSuggestions({
              session,
              template: tpl,
              exercises: store.exercises,
              priorSessions: store.sessions,
            });
            store.saveSession(session);
            onClearWorkout();
            onFinishSession({ session, prs, suggestions });
          }}
        />
      </Suspense>
    );
  }

  return null;
}
