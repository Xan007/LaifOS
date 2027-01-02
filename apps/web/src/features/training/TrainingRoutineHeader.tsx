import { ChevronDown, Leaf, Play, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RoutineReadiness } from './RoutineReadiness';
import { useId, useMemo } from 'react';
import {
  TRAINING_EQUIPMENT_LABELS_ES,
  estimateMobilityDurationMinutes,
  findIncompatibleExercises,
  formatTodayEquipmentLabel,
  groupRoutines,
  resolveWarmupForRoutine,
  routineFamily,
  type CalisthenicsExercise,
  type DailyWellbeingStatus,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { EASE_EDITORIAL, SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { TrainingExercisePreviewList } from './TrainingExercisePreviewList';
import { TrainingRoutineMenu } from './TrainingRoutineMenu';
import { WarmupPreviewStrip } from './WarmupPreviewStrip';
import type { LinkedTrainingHabitBridge, TrainingStore } from './types';

function formatVariantPillLabel(variant: WorkoutTemplate, rootName?: string): string {
  if (!variant.familyId) return 'Original';
  if (rootName && variant.name.startsWith(rootName)) {
    const match = /^\((.+)\)$/.exec(variant.name.slice(rootName.length).trim());
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return variant.name;
}

export interface TrainingRoutineHeaderProps {
  store: TrainingStore;
  template: WorkoutTemplate;
  isDesktop: boolean;
  todayWellbeing: DailyWellbeingStatus;
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  warmupChecked: boolean;
  linkedHabit?: LinkedTrainingHabitBridge;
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
  onOpenQuickSession?: () => void;
  onOpenAiVariants?: (tpl: WorkoutTemplate) => void;
  onOpenAiCreate?: () => void;
  onOpenGuide?: () => void;
  onHoverExercise?: (ex: CalisthenicsExercise | null) => void;
  onSelectExercise?: (id: string) => void;
}

export function TrainingRoutineHeader({
  store, template, isDesktop, todayWellbeing, todayEquipment, todayOverrides,
  warmupChecked, linkedHabit, onToggleWarmup, onOpenWarmup, onClearTodayEquipment,
  onSelectVariant, onOpenMobileSheet, onOpenEquipment, onOpenSwap, onStartWorkout,
  onOpenGentleDay, onStartMobilityQuick, onClearRestDay, onEditTemplate,
  onRequestDeleteTemplate, onOpenQuickSession, onOpenAiVariants, onOpenAiCreate,
  onOpenGuide, onHoverExercise, onSelectExercise,
}: TrainingRoutineHeaderProps) {
  const reduced = useReducedMotion();
  const variantPillId = useId();
  const { nextSession, settings, updateSettings } = store;
  const isMobility = template.kind === 'mobility';
  const isCircuit = !isMobility && template.executionStyle === 'circuit';
  const circuitRounds = isCircuit && template.exercises.length > 0 ? Math.max(1, ...template.exercises.map((ex) => ex.targetSets)) : 0;
  const isNext = !isMobility && settings.schedulingMode === 'rotation' && nextSession.template?.id === template.id;
  const variants = store.templates.filter((t) => routineFamily(t) === routineFamily(template));
  const rootTemplate = variants.find((v) => !v.familyId) ?? variants[0];
  const strengthCount = groupRoutines(store.templates).filter((t) => t.kind !== 'mobility').length;
  const unresolved = (!isMobility ? findIncompatibleExercises(template, store.exercises, todayEquipment) : []).filter((it) => !todayOverrides[it.templateIndex]);
  const missingEqLabels = Array.from(new Set(unresolved.map((it) => TRAINING_EQUIPMENT_LABELS_ES[it.exercise.equipment]))).join(', ');
  const overrideCount = Object.keys(todayOverrides).length;
  const resolvedWarmup = useMemo(() => (isMobility ? null : resolveWarmupForRoutine(template, settings, store.exercises)), [isMobility, template, settings, store.exercises]);

  if (todayWellbeing === 'rest') {
    return (
      <div className="space-y-4 py-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">Hoy toca descansar</h2>
          {!isDesktop && onOpenMobileSheet && (
            <button type="button" onClick={onOpenMobileSheet} aria-label="Abrir secciones de entreno"
              className="inline-flex min-h-12 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
              Entreno <ChevronDown size={15} />
            </button>
          )}
        </div>
        <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">Tu próxima rutina sigue guardada.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
          <button type="button" onClick={onStartMobilityQuick} className="min-h-12 cursor-pointer font-medium text-[var(--accent)] hover:underline">Movilidad 6 min</button>
          <button type="button" onClick={onClearRestDay} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">Entrenar hoy</button>
          {onOpenQuickSession && <button type="button" onClick={onOpenQuickSession} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">Sesión libre</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {isDesktop ? (
              <h2 className="break-words [overflow-wrap:anywhere] text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">{template.name}</h2>
            ) : (
              <button type="button" onClick={onOpenMobileSheet} aria-haspopup="dialog" aria-label={template.name + ', cambiar rutina'}
                className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-xl text-left text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
                <span className="break-words [overflow-wrap:anywhere]">{template.name}</span>
                <ChevronDown size={22} className="shrink-0 text-[var(--accent)]" />
              </button>
            )}
          </div>
          <TrainingRoutineMenu
            template={template} strengthCount={strengthCount} settings={settings} todayEquipment={todayEquipment}
            onOpenGentleDay={onOpenGentleDay} onEditTemplate={onEditTemplate} onOpenEquipment={onOpenEquipment}
            onOpenAiVariants={onOpenAiVariants} onOpenAiCreate={onOpenAiCreate} onOpenGuide={onOpenGuide}
            onUpdateSettings={updateSettings} onRequestDeleteTemplate={onRequestDeleteTemplate}
          />
        </div>

        {variants.length > 1 && onSelectVariant && (
          <div role="group" aria-label="Variantes"
            className="flex min-w-0 items-center gap-1 overflow-x-auto pt-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {variants.map((v) => {
              const active = v.id === template.id;
              return (
                <button type="button" key={v.id} aria-pressed={active}
                  onClick={() => { if (!active) { triggerHaptic('selection'); onSelectVariant(v.id); } }}
                  className={`tr-press relative isolate !min-h-8 !min-w-0 max-w-44 shrink-0 cursor-pointer truncate rounded-full px-3 text-xs font-medium transition-colors ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}>
                  {active && (
                    <motion.span layoutId={reduced ? undefined : variantPillId}
                      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]" />
                  )}
                  <span>{formatVariantPillLabel(v, rootTemplate?.name)}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)]">
          {isNext && <span className="font-medium text-[var(--accent)]">Para hoy</span>}
          <span className="tabular-nums text-[var(--ink)]">
            {isMobility ? `${template.exercises.length} posturas, ~${estimateMobilityDurationMinutes(template)} min` : `${template.exercises.length} ${template.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}`}
          </span>
          {isCircuit && circuitRounds > 0 && <span className="text-xs tabular-nums">{circuitRounds} {circuitRounds === 1 ? 'vuelta' : 'vueltas'}</span>}
          {todayEquipment !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] py-0.5 pr-1 pl-2.5 text-[11px] font-medium text-[var(--ink)]">
              <button type="button" onClick={onOpenEquipment} className="cursor-pointer hover:underline">{formatTodayEquipmentLabel(todayEquipment)}</button>
              <button type="button" aria-label="Quitar filtro de equipo" onClick={onClearTodayEquipment}
                className="grid size-4 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]">
                <X size={11} />
              </button>
            </span>
          )}
        </div>
      </div>

      {linkedHabit?.atRisk && linkedHabit.warningEs && (
        <p className="flex items-center gap-1.5 text-xs leading-relaxed text-[var(--tr-muscle-recovering)]">
          <Leaf size={13} className="shrink-0" aria-hidden="true" />
          <span>{linkedHabit.warningEs}</span>
        </p>
      )}
      {isNext && nextSession.whisperEs && <p className="text-xs leading-relaxed text-[var(--tr-muscle-recovering)]">{nextSession.whisperEs}</p>}
      {!isMobility && (
        <RoutineReadiness
          store={store}
          template={template}
          overrides={todayOverrides}
          equipment={todayEquipment}
          select={onSelectVariant}
          adapt={() => onStartWorkout(template, true)}
        />
      )}
      {unresolved.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span>{unresolved.length === 1 ? `1 ejercicio usa ${missingEqLabels} (no disponible hoy)` : `${unresolved.length} ejercicios usan ${missingEqLabels} (no disponible hoy)`}</span>
          <button type="button" onClick={onOpenSwap} className="min-h-10 cursor-pointer font-medium text-[var(--accent)] hover:underline">Cambiar</button>
        </div>
      )}
      {unresolved.length === 0 && overrideCount > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span>{overrideCount === 1 ? '1 cambio aplicado para hoy' : `${overrideCount} cambios aplicados para hoy`}</span>
          <button type="button" onClick={onOpenSwap} className="min-h-10 cursor-pointer font-medium text-[var(--accent)] hover:underline">Ver cambios</button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={template.id}
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_EDITORIAL } }}
          exit={reduced ? { opacity: 1 } : { opacity: 0, y: -4, transition: { duration: 0.16, ease: EASE_EDITORIAL } }}
        >
          {!isMobility && resolvedWarmup && <WarmupPreviewStrip warmup={resolvedWarmup} checked={warmupChecked} onToggle={onToggleWarmup} onEdit={onOpenWarmup} />}
          <TrainingExercisePreviewList
            template={template} exercises={store.exercises} todayOverrides={todayOverrides}
            isDesktop={isDesktop} onHoverExercise={onHoverExercise} onSelectExercise={onSelectExercise}
          />
        </motion.div>
      </AnimatePresence>

      <Button type="button" variant="primary" onClick={() => onStartWorkout(template, unresolved.length > 0)}
        className="tr-press training-start inline-flex h-12 min-h-12 w-full items-center justify-center gap-2 px-5 text-base!">
        <Play size={18} /> {isMobility ? 'Empezar movilidad' : 'Empezar'}
      </Button>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs font-medium text-[var(--ink-soft)]">
        <button type="button" onClick={() => (isMobility ? onOpenGentleDay() : onStartWorkout(template, true))} className="!min-h-9 !min-w-0 cursor-pointer transition-colors hover:text-[var(--ink)]">Ajustar hoy</button>
        {onOpenQuickSession && <button type="button" onClick={onOpenQuickSession} className="!min-h-9 !min-w-0 cursor-pointer transition-colors hover:text-[var(--ink)]">Sesión libre</button>}
        {onOpenAiVariants && <button type="button" onClick={() => onOpenAiVariants(template)} className="!min-h-9 !min-w-0 cursor-pointer transition-colors hover:text-[var(--accent)]">Variante con IA</button>}
      </div>
    </div>
  );
}
