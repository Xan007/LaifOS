import { useState } from 'react';
import { Check, Clock, Flame, Timer } from 'lucide-react';
import {
  formatTimerMs,
  matchStepTrackId,
  remainingTimerMs,
  resolveStepDependencies,
  scaleIngredientLabel,
  type CookTimer,
  type CookTrack,
  type PriceBookEntry,
  type RecipeStep,
  type ShoppingGroup,
} from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Switcher } from '../Controls';
import { measure } from '../presentation';
import { CookTrackIcon } from './CookTrackIcon';

const SCALES = [0.5, 1, 2] as const;

export function CookOverviewSheet({
  group,
  book = [],
  tracks,
  scale,
  onChangeScale,
  autoStartTimers,
  onToggleAutoStart,
  completedStepIds,
  currentStepId,
  timers,
  now,
  onJumpToStep,
  onToggleStepDone,
  close,
}: {
  group: ShoppingGroup;
  book?: PriceBookEntry[];
  tracks: readonly CookTrack[];
  scale?: number;
  onChangeScale?: (next: number) => void;
  autoStartTimers?: boolean;
  onToggleAutoStart?: () => void;
  completedStepIds: readonly string[];
  currentStepId?: string;
  timers: readonly CookTimer[];
  now: number;
  onJumpToStep: (index: number) => void;
  onToggleStepDone: (stepId: string) => void;
  close: () => void;
}) {
  const [tab, setTab] = useState<'ingredients' | 'steps'>('ingredients');
  const steps = group.steps ?? [];
  const doneSet = new Set(completedStepIds);

  const renderStepRow = (step: RecipeStep, index: number) => {
    const done = doneSet.has(step.id);
    const active = step.id === currentStepId;
    const stepTimer = timers.find((t) => t.stepId === step.id);
    const remMs = stepTimer ? remainingTimerMs(stepTimer, now) : undefined;
    const dep = resolveStepDependencies(step, steps, completedStepIds, timers, now);

    return (
      <div key={step.id} className={`cook-map-row ${active ? 'is-current' : ''} ${done ? 'is-done' : ''}`}>
        <button
          type="button"
          className="cook-map-check-btn"
          aria-label={done ? `Desmarcar paso ${index + 1}` : `Marcar paso ${index + 1} listo`}
          onClick={() => onToggleStepDone(step.id)}
        >
          <span className={`cook-mise-check ${done ? 'is-checked' : ''}`}>
            {done && <Check size={13} strokeWidth={2.6} />}
          </span>
        </button>
        <button
          type="button"
          className="cook-map-jump"
          onClick={() => {
            onJumpToStep(index);
            close();
          }}
        >
          <span className="cook-map-info">
            <span className="cook-map-title">
              {index + 1}. {step.title?.trim() || step.text}
            </span>
            {!done && !dep.ready && dep.waiting[0] && (
              <span className="cook-map-sub">
                <Clock size={11} aria-hidden />
                Después de: {dep.waiting[0].label}
              </span>
            )}
            {step.temperatureC != null && (
              <span className="cook-map-sub">
                <Flame size={11} aria-hidden />
                {step.temperatureC} °C
              </span>
            )}
          </span>
          {stepTimer && (
            <span className="cook-map-timer">
              <Timer size={11} aria-hidden />
              {stepTimer.pausedRemainingMs == null && remMs === 0 ? 'Listo' : formatTimerMs(remMs ?? 0)}
            </span>
          )}
        </button>
      </div>
    );
  };

  return (
    <BottomSheet title={tab === 'ingredients' ? 'Ingredientes' : 'Pasos e hilos'} close={close}>
      <div className="market cook-overview-sheet">
        <Switcher
          label="Vista de receta"
          options={['ingredients', 'steps'] as const}
          current={tab}
          select={setTab}
          format={(v) => (v === 'ingredients' ? 'Ingredientes' : `Pasos (${completedStepIds.length}/${steps.length})`)}
        />

        {tab === 'steps' && onToggleAutoStart && (
          <div className="cook-scale-bar">
            <span className="cook-scale-label">Iniciar temporizadores tras 5 s</span>
            <button
              type="button"
              className={`cook-scale-pill ${autoStartTimers ? 'is-active' : ''}`}
              aria-pressed={autoStartTimers}
              onClick={onToggleAutoStart}
            >
              {autoStartTimers ? 'Sí' : 'No'}
            </button>
          </div>
        )}

        {tab === 'ingredients' ? (
          <>
            {onChangeScale && scale != null && (
              <div className="cook-scale-bar" aria-label="Ajustar porciones">
                <span className="cook-scale-label">
                  {group.servings ? `${Number(group.servings.toFixed(1))} porciones` : 'Porciones'}
                </span>
                <div className="cook-scale-pills">
                  {SCALES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`cook-scale-pill ${scale === s ? 'is-active' : ''}`}
                      onClick={() => onChangeScale(s)}
                    >
                      {s === 0.5 ? '½×' : `${s}×`}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <ul className="cook-sheet-ingredients">
              {group.items.map((item, i) => {
                const amount = measure(item, book);
                return (
                  <li key={`${i}-${item.name}`}>
                    {amount ? `${amount} ${item.name}`.trim() : scaleIngredientLabel(item.quantity, item.unit, item.name)}
                  </li>
                );
              })}
            </ul>
          </>
        ) : tracks.length >= 2 ? (
          <div className="cook-map-groups">
            {tracks.map((track) => {
              const items = steps
                .map((step, index) => ({ step, index }))
                .filter(({ step }) => matchStepTrackId(step.track, tracks) === track.id);
              if (items.length === 0) return null;
              return (
                <div key={track.id} className="cook-map-group">
                  <div className="cook-map-group-head">
                    <CookTrackIcon track={track} size={14} />
                    <strong>{track.label}</strong>
                  </div>
                  {items.map(({ step, index }) => renderStepRow(step, index))}
                </div>
              );
            })}
            {steps.some((s) => !s.track) && (
              <div className="cook-map-group">
                <div className="cook-map-group-head">
                  <strong>General</strong>
                </div>
                {steps.map((step, index) => (!step.track ? renderStepRow(step, index) : null))}
              </div>
            )}
          </div>
        ) : (
          <div className="cook-map-groups">
            {steps.map((step, index) => renderStepRow(step, index))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
