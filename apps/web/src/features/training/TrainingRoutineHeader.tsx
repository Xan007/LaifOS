import { Check, ChevronDown, Pencil, Play, Plus, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useId, useMemo } from 'react';
import {
  routineFamily, groupRoutines,
  TRAINING_EQUIPMENT_LABELS_ES,
  estimateMobilityDurationMinutes,
  findIncompatibleExercises,
  formatTodayEquipmentLabel,
  formatWarmupMinutes,
  resolveWarmupForRoutine,
  type CalisthenicsExercise,
  type DailyWellbeingStatus,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { TrainingExercisePreviewList } from './TrainingExercisePreviewList';
import { TrainingRoutineMenu } from './TrainingRoutineMenu';
import type { TrainingStore } from './types';

function formatVariantPillLabel(variant: WorkoutTemplate, rootName?: string): string {
  if (!variant.familyId) return 'Original';
  if (rootName && variant.name.startsWith(rootName)) {
    const rest = variant.name.slice(rootName.length).trim();
    const match = /^\((.+)\)$/.exec(rest);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return variant.name;
}

export function TrainingRoutineHeader({
  store, template, isDesktop, todayWellbeing, todayEquipment, todayOverrides,
  warmupChecked, onToggleWarmup, onOpenWarmup, onClearTodayEquipment,
  onSelectVariant, onOpenMobileSheet, onOpenEquipment, onOpenSwap, onStartWorkout,
  onOpenGentleDay, onStartMobilityQuick, onClearRestDay, onEditTemplate,
  onRequestDeleteTemplate, onOpenQuickSession, onOpenGuide, onHoverExercise, onSelectExercise,
}: {
  store: TrainingStore;
  template: WorkoutTemplate;
  isDesktop: boolean;
  todayWellbeing: DailyWellbeingStatus;
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  warmupChecked: boolean;
  onToggleWarmup: () => void;
  onOpenWarmup: () => void;
  onClearTodayEquipment: () => void;
  onOpenMobileSheet?: () => void;
  onOpenEquipment: () => void;
  onOpenSwap: () => void;
  onSelectVariant?: (id: string) => void;
  onStartWorkout: (tpl: WorkoutTemplate, adapt?: boolean) => void;
  onOpenGentleDay: () => void;
  onStartMobilityQuick: () => void;
  onClearRestDay: () => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
  onOpenTimerSetup?: () => void;
  onOpenQuickSession?: () => void;
  onOpenGuide?: () => void;
  onHoverExercise?: (ex: CalisthenicsExercise | null) => void;
  onSelectExercise?: (id: string) => void;
}) {
  const reduced = useReducedMotion();
  const variantPillId = useId();
  const { nextSession, settings, updateSettings } = store;
  const isMobility = template.kind === 'mobility';
  const isCircuit = !isMobility && template.executionStyle === 'circuit';
  const circuitRounds = isCircuit && template.exercises.length > 0
    ? Math.max(1, ...template.exercises.map((ex) => ex.targetSets))
    : 0;
  const isRotation = settings.schedulingMode === 'rotation';
  const isNext = !isMobility && isRotation && nextSession.template?.id === template.id;
  const variants = store.templates.filter(t => routineFamily(t) === routineFamily(template));
  const rootTemplate = variants.find(v => !v.familyId) ?? variants[0];
  const strengthCount = groupRoutines(store.templates).filter((t) => t.kind !== 'mobility').length;
  const incompatible = !isMobility ? findIncompatibleExercises(template, store.exercises, todayEquipment) : [];
  const unresolved = incompatible.filter((item) => !todayOverrides[item.templateIndex]);
  const missingEqLabels = Array.from(
    new Set(unresolved.map((item) => TRAINING_EQUIPMENT_LABELS_ES[item.exercise.equipment])),
  ).join(', ');
  const overrideCount = Object.keys(todayOverrides).length;

  const resolvedWarmup = useMemo(
    () => (isMobility ? null : resolveWarmupForRoutine(template, settings, store.exercises)),
    [isMobility, template, settings, store.exercises],
  );
  const warmupMinutes = resolvedWarmup ? formatWarmupMinutes(resolvedWarmup.totalSeconds) : 3;

  if (todayWellbeing === 'rest') {
    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
            Hoy toca descansar
          </h2>
          {!isDesktop && onOpenMobileSheet && (
            <button
              type="button"
              onClick={onOpenMobileSheet}
              aria-label="Abrir secciones de entreno"
              className="inline-flex min-h-12 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              Entreno <ChevronDown size={15} />
            </button>
          )}
        </div>
        <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
          Tu próxima rutina sigue guardada.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
          <button type="button" onClick={onStartMobilityQuick} className="min-h-12 cursor-pointer font-medium text-[var(--accent)] hover:underline">
            Movilidad 6 min
          </button>
          <button type="button" onClick={onClearRestDay} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
            Entrenar hoy
          </button>
          {onOpenQuickSession && (
            <button type="button" onClick={onOpenQuickSession} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
              Sesión libre
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {isDesktop ? (
              <h2 className="break-words [overflow-wrap:anywhere] text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">{template.name}</h2>
            ) : (
              <button
                type="button"
                onClick={onOpenMobileSheet}
                aria-haspopup="dialog"
                aria-label={template.name + ', abrir secciones de entreno'}
                className="inline-flex max-w-full cursor-pointer items-center gap-1.5 text-left text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]"
              >
                <span className="break-words [overflow-wrap:anywhere]">{template.name}</span>
                <ChevronDown size={19} className="shrink-0 text-[var(--ink-soft)]" />
              </button>
            )}
          </div>

          <TrainingRoutineMenu
            template={template}
            strengthCount={strengthCount}
            settings={settings}
            todayEquipment={todayEquipment}
            onOpenGentleDay={onOpenGentleDay}
            onEditTemplate={onEditTemplate}
            onOpenEquipment={onOpenEquipment}
            onUpdateSettings={updateSettings}
            onRequestDeleteTemplate={onRequestDeleteTemplate}
          />
        </div>

        {variants.length > 1 && onSelectVariant && (
          <div
            role="group"
            aria-label="Variantes"
            className="flex min-w-0 items-center gap-1 overflow-x-auto pt-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {variants.map((v) => {
              const active = v.id === template.id;
              return (
                <button
                  type="button"
                  key={v.id}
                  aria-pressed={active}
                  onClick={() => {
                    if (!active) {
                      triggerHaptic('selection');
                      onSelectVariant(v.id);
                    }
                  }}
                  className={`tr-press relative isolate !min-h-8 !min-w-0 max-w-44 shrink-0 cursor-pointer truncate rounded-full px-3 text-xs font-medium transition-colors ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={variantPillId}
                      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
                    />
                  )}
                  <span>{formatVariantPillLabel(v, rootTemplate?.name)}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)]">
          {isNext && <span className="font-medium text-[var(--accent)]">Sigue hoy</span>}
          <span className="tabular-nums text-[var(--ink)]">
            {isMobility
              ? `${template.exercises.length} posturas, ~${estimateMobilityDurationMinutes(template)} min`
              : `${template.exercises.length} ${template.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}`}
          </span>
          {isCircuit && circuitRounds > 0 && (
            <span className="text-xs tabular-nums">
              {circuitRounds} {circuitRounds === 1 ? 'vuelta' : 'vueltas'}
            </span>
          )}
          {todayEquipment !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] py-0.5 pr-1 pl-2.5 text-[11px] font-medium text-[var(--ink)]">
              <button type="button" onClick={onOpenEquipment} className="cursor-pointer hover:underline">
                {formatTodayEquipmentLabel(todayEquipment)}
              </button>
              <button
                type="button"
                aria-label="Quitar filtro de equipo"
                onClick={onClearTodayEquipment}
                className="grid size-4 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
              >
                <X size={11} />
              </button>
            </span>
          )}
        </div>
      </div>

      {isNext && nextSession.whisperEs && (
        <p className="text-xs leading-relaxed text-[var(--tr-muscle-recovering)]">{nextSession.whisperEs}</p>
      )}

      {unresolved.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span>
            {unresolved.length === 1
              ? `1 ejercicio usa ${missingEqLabels} (no disponible hoy)`
              : `${unresolved.length} ejercicios usan ${missingEqLabels} (no disponible hoy)`}
          </span>
          <button type="button" onClick={onOpenSwap} className="min-h-12 cursor-pointer font-medium text-[var(--accent)] hover:underline">
            Cambiar
          </button>
        </div>
      )}

      {unresolved.length === 0 && overrideCount > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span>{overrideCount === 1 ? '1 cambio aplicado para hoy' : `${overrideCount} cambios aplicados para hoy`}</span>
          <button type="button" onClick={onOpenSwap} className="min-h-12 cursor-pointer font-medium text-[var(--accent)] hover:underline">
            Ver cambios
          </button>
        </div>
      )}

      <div className="space-y-2">
          {!isMobility && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={warmupChecked}
                onPointerDown={() => void import('./WorkoutTimerView').catch(() => undefined)}
                onClick={onToggleWarmup}
                className="inline-flex min-h-12 cursor-pointer items-center gap-2 flex-1 text-sm text-[var(--ink)] transition-colors hover:text-[var(--ink)]"
              >
                <span
                  className={`grid size-5 place-items-center rounded-[5px] border transition-colors ${
                    warmupChecked
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--line)] bg-transparent'
                  }`}
                >
                  {warmupChecked && <Check size={11} strokeWidth={2.75} />}
                </span>
                <span className="tabular-nums">Calentar {warmupMinutes} min</span>
              </button>
              <IconButton
                type="button"
                aria-label="Editar calentamiento"
                title="Editar calentamiento"
                onClick={onOpenWarmup}
                className="grid size-12 place-items-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Pencil size={17} />
              </IconButton>
            </div>
          )}
        <div className="flex items-center gap-3">
          <Button type="button" variant="primary" onClick={() => onStartWorkout(template, unresolved.length > 0)}
            className="tr-press inline-flex h-12 min-h-12 flex-1 items-center justify-center gap-2 px-5 text-base!">
            <Play size={18} /> Empezar
          </Button>
          {!isMobility && <Button type="button" variant="quiet" onClick={() => onStartWorkout(template, true)}
            className="tr-press min-h-12 rounded-full px-3 text-sm">Adaptar hoy</Button>}
        </div>
        {(onOpenQuickSession || onOpenGuide) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {onOpenQuickSession ? (
              <button
                type="button"
                onClick={onOpenQuickSession}
                className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1 px-1 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                <Plus size={13} aria-hidden="true" /> Sesión libre
              </button>
            ) : <span />}
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="!min-h-8 !min-w-0 cursor-pointer px-1 text-xs text-[var(--ink-soft)] underline decoration-[var(--line)] underline-offset-4 transition-colors hover:text-[var(--ink)]"
              >
                ¿Por dónde empiezo?
              </button>
            )}
          </div>
        )}
      </div>
      <TrainingExercisePreviewList
        template={template}
        exercises={store.exercises}
        todayOverrides={todayOverrides}
        isDesktop={isDesktop}
        onHoverExercise={onHoverExercise}
        onSelectExercise={onSelectExercise}
      />

    </div>
  );
}
