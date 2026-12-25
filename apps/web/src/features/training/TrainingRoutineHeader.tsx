import { useState } from 'react';
import { ChevronDown, MoreHorizontal, Play, Timer } from 'lucide-react';
import {
  TRAINING_EQUIPMENT_LABELS_ES,
  estimateMobilityDurationMinutes,
  findIncompatibleExercises,
  formatTodayEquipmentLabel,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import type { TrainingStore } from './types';

export function TrainingRoutineHeader({
  store,
  template,
  isDesktop,
  todayEquipment,
  todayOverrides,
  fatiguedCount,
  firstMobilityTpl,
  onOpenMobileSheet,
  onOpenEquipment,
  onOpenSwap,
  onStartWorkout,
  onStartWarmup,
  onEditTemplate,
  onOpenAdaptAi,
  onOpenHistory,
  onOpenTimerSetup,
}: {
  store: TrainingStore;
  template: WorkoutTemplate;
  isDesktop: boolean;
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  fatiguedCount: number;
  firstMobilityTpl: WorkoutTemplate | null;
  onOpenMobileSheet?: () => void;
  onOpenEquipment: () => void;
  onOpenSwap: () => void;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onStartWarmup: (tpl: WorkoutTemplate) => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onOpenAdaptAi: (tpl: WorkoutTemplate) => void;
  onOpenHistory: () => void;
  onOpenTimerSetup: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { nextSession, settings, updateSettings } = store;

  const isMobility = template.kind === 'mobility';
  const isNext = !isMobility && settings.schedulingMode === 'rotation' && nextSession.template?.id === template.id;
  const incompatible = !isMobility ? findIncompatibleExercises(template, store.exercises, todayEquipment) : [];
  const unresolved = incompatible.filter((item) => !todayOverrides[item.templateIndex]);
  const missingEqLabels = Array.from(
    new Set(unresolved.map((item) => TRAINING_EQUIPMENT_LABELS_ES[item.exercise.equipment])),
  ).join(', ');
  const overrideCount = Object.keys(todayOverrides).length;

  return (
    <div className="space-y-2.5 border-b border-[var(--line)] pb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {isDesktop ? (
            <h2 className="truncate text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">{template.name}</h2>
          ) : (
            <button
              type="button"
              onClick={onOpenMobileSheet}
              aria-haspopup="dialog"
              className="inline-flex max-w-full cursor-pointer items-center gap-1.5 text-left text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]"
            >
              <span className="truncate">{template.name}</span>
              <ChevronDown size={19} className="shrink-0 text-[var(--ink-soft)]" />
            </button>
          )}
          {isMobility ? (
            <span className="hidden shrink-0 text-[11px] text-[var(--ink-faint)] sm:inline">Movilidad</span>
          ) : isNext ? (
            <span className="hidden shrink-0 text-[11px] font-medium text-[var(--accent)] sm:inline">Siguiente</span>
          ) : null}
        </div>

        <div className="relative flex shrink-0 items-center gap-1.5">
          <IconButton
            type="button"
            aria-label="Abrir Timer"
            title="Timer"
            onClick={onOpenTimerSetup}
            className="grid size-10 place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <Timer size={16} />
          </IconButton>
          {!isMobility && (
            <Button
              type="button"
              variant="quiet"
              onClick={() => onStartWarmup(template)}
              className="hidden min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] sm:inline-flex"
            >
              Calentar 3 min
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            onClick={() => onStartWorkout(template)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium sm:px-5"
          >
            <Play size={14} /> Empezar
          </Button>
          <IconButton
            type="button"
            aria-label="Más opciones"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="grid size-10 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <MoreHorizontal size={17} />
          </IconButton>

          <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones de rutina">
            <div className="flex flex-col gap-0.5 text-xs">
              {!isMobility && (
                <button type="button" onClick={() => { setMenuOpen(false); onStartWarmup(template); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)] sm:hidden">
                  Calentar 3 min
                </button>
              )}
              <button type="button" onClick={() => { setMenuOpen(false); onEditTemplate(template); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
                Editar rutina
              </button>
              {!isMobility && settings.schedulingMode === 'rotation' && !isNext && (
                <button type="button" onClick={() => { setMenuOpen(false); updateSettings({ nextTemplateId: template.id }); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
                  Dejar como siguiente
                </button>
              )}
              {!isMobility && (
                <button type="button" onClick={() => { setMenuOpen(false); onOpenAdaptAi(template); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--accent)] hover:bg-[var(--bg-inset)]">
                  Adaptar hoy con IA
                </button>
              )}
              <button type="button" onClick={() => { setMenuOpen(false); onOpenHistory(); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
                Historial
              </button>
              <button type="button" onClick={() => { setMenuOpen(false); updateSettings({ bodyModel: settings.bodyModel === 'female' ? 'male' : 'female' }); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
                Silueta: {settings.bodyModel === 'female' ? 'Femenina' : 'Masculina'}
              </button>
            </div>
          </Popover>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[var(--ink-faint)]">
        <span className="shrink-0 whitespace-nowrap tabular-nums">
          {isMobility
            ? `${template.exercises.length} posturas, ~${estimateMobilityDurationMinutes(template)} min`
            : `${template.exercises.length} ${template.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}`}
        </span>
        {!isMobility && (
          <>
            <button
              type="button"
              onClick={onOpenEquipment}
              aria-haspopup="dialog"
              className={`tr-press inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs transition-colors ${
                todayEquipment !== null
                  ? 'bg-[var(--accent)] font-medium text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              <span>{formatTodayEquipmentLabel(todayEquipment)}</span>
              <ChevronDown size={12} className="shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onStartWarmup(template)}
              className="tr-press inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] sm:hidden"
            >
              Calentar 3 min
            </button>
          </>
        )}
      </div>

      {isNext && nextSession.whisperEs && (
        <p className="text-xs text-[var(--tr-muscle-recovering)]">{nextSession.whisperEs}</p>
      )}

      {!isMobility && fatiguedCount >= 2 && firstMobilityTpl && (
        <p className="text-xs text-[var(--ink-faint)]">
          Hoy tienes varios músculos cansados — puedes hacer{' '}
          <button
            type="button"
            onClick={() => onStartWorkout(firstMobilityTpl)}
            className="cursor-pointer font-medium text-[var(--ink-soft)] underline decoration-[var(--line)] underline-offset-2 hover:text-[var(--ink)]"
          >
            {firstMobilityTpl.name}
          </button>{' '}
          sin mover tu rotación.
        </p>
      )}

      {unresolved.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-[var(--ink-soft)]">
          <span>
            {unresolved.length === 1
              ? `1 ejercicio usa ${missingEqLabels} (no disponible hoy)`
              : `${unresolved.length} ejercicios usan ${missingEqLabels} (no disponible hoy)`}
          </span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={onOpenSwap} className="cursor-pointer font-medium text-[var(--accent)] hover:underline">
              Cambiar para hoy
            </button>
            <button type="button" onClick={() => onOpenAdaptAi(template)} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
              Adaptar con IA
            </button>
          </div>
        </div>
      )}

      {unresolved.length === 0 && overrideCount > 0 && (
        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-[var(--ink-soft)]">
          <span>{overrideCount === 1 ? '1 cambio aplicado para hoy' : `${overrideCount} cambios aplicados para hoy`}</span>
          <button type="button" onClick={onOpenSwap} className="cursor-pointer font-medium text-[var(--accent)] hover:underline">
            Ver cambios
          </button>
        </div>
      )}
    </div>
  );
}
