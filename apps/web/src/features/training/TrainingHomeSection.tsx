import { useState } from 'react';
import { ChevronDown, MoreHorizontal, Play, Plus, Timer } from 'lucide-react';
import {
  TRAINING_EQUIPMENT_LABELS_ES,
  findIncompatibleExercises,
  formatTodayEquipmentLabel,
  type MuscleFeelStatus,
  type MuscleGroup,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { AnatomicalBodyMap, type MuscleClickAnchor } from './AnatomicalBodyMap';
import { MuscleFeelPopover, type DesktopMuscleSelection } from './MuscleFeelPopover';
import { TrainingRoutineStrip } from './TrainingRoutineStrip';
import type { TrainingStore } from './types';

export function TrainingHomeSection({
  store,
  selectedTemplate,
  previewMuscles,
  todayEquipment,
  todayOverrides,
  desktopSelection,
  onClearDesktopMuscle,
  onOpenEquipment,
  onOpenSwap,
  onSelectTemplate,
  onHoverTemplate,
  onOpenMobileSheet,
  onStartWorkout,
  onEditTemplate,
  onNewTemplate,
  onSelectMuscle,
  onSaveMuscleFeel,
  onOpenAdaptAi,
  onOpenHistory,
  onOpenTimerSetup,
}: {
  store: TrainingStore;
  selectedTemplate: WorkoutTemplate | null;
  previewMuscles: readonly MuscleGroup[];
  todayEquipment: TodayEquipmentSelection;
  todayOverrides: Readonly<Record<number, string>>;
  desktopSelection: DesktopMuscleSelection | null;
  onClearDesktopMuscle: () => void;
  onOpenEquipment: () => void;
  onOpenSwap: () => void;
  onSelectTemplate?: (id: string) => void;
  onHoverTemplate?: (id: string | null) => void;
  onOpenMobileSheet?: () => void;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onNewTemplate: () => void;
  onSelectMuscle: (muscle: MuscleGroup, anchor?: MuscleClickAnchor) => void;
  onSaveMuscleFeel: (muscle: MuscleGroup, status: MuscleFeelStatus, note?: string) => void;
  onOpenAdaptAi: (tpl: WorkoutTemplate) => void;
  onOpenHistory: () => void;
  onOpenTimerSetup: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  const [menuOpen, setMenuOpen] = useState(false);
  const { nextSession, muscleMap, settings, updateSettings } = store;

  const isNext =
    settings.schedulingMode === 'rotation' &&
    Boolean(selectedTemplate && nextSession.template?.id === selectedTemplate.id);

  const incompatible = selectedTemplate
    ? findIncompatibleExercises(selectedTemplate, store.exercises, todayEquipment)
    : [];
  const unresolved = incompatible.filter((item) => !todayOverrides[item.templateIndex]);
  const missingEqLabels = Array.from(
    new Set(unresolved.map((item) => TRAINING_EQUIPMENT_LABELS_ES[item.exercise.equipment])),
  ).join(', ');
  const overrideCount = Object.keys(todayOverrides).length;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Desktop routine chips strip + rotation toggle (only when >= 1 routines) */}
      {isDesktop && onSelectTemplate && (
        <TrainingRoutineStrip
          templates={store.templates}
          selectedId={selectedTemplate?.id}
          nextTemplateId={nextSession.template?.id}
          schedulingMode={settings.schedulingMode}
          onSelect={onSelectTemplate}
          onHover={onHoverTemplate}
          onModeChange={(schedulingMode) => updateSettings({ schedulingMode })}
        />
      )}

      {/* Block 1: Clean routine header */}
      {selectedTemplate ? (
        <div className="space-y-2.5 border-b border-[var(--line)] pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                {isDesktop ? (
                  <h2 className="truncate text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
                    {selectedTemplate.name}
                  </h2>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenMobileSheet}
                    aria-haspopup="dialog"
                    className="inline-flex max-w-full cursor-pointer items-center gap-1.5 text-left text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]"
                  >
                    <span className="truncate">{selectedTemplate.name}</span>
                    <ChevronDown size={19} className="shrink-0 text-[var(--ink-soft)]" />
                  </button>
                )}
                {isNext && (
                  <span className="hidden shrink-0 text-[11px] font-medium text-[var(--accent)] sm:inline">
                    Siguiente
                  </span>
                )}
              </div>

              <div className="flex flex-nowrap items-center gap-2 text-xs text-[var(--ink-faint)]">
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                  {selectedTemplate.exercises.length}{' '}
                  {selectedTemplate.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}
                </span>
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
              </div>
            </div>

            <div className="relative flex shrink-0 items-center gap-1.5">
              <IconButton
                type="button"
                aria-label="Abrir Timer"
                title="Timer"
                onClick={onOpenTimerSetup}
                className="grid size-10 place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] sm:hidden"
              >
                <Timer size={16} />
              </IconButton>

              <Button
                type="button"
                variant="quiet"
                onClick={onOpenTimerSetup}
                className="hidden min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--ink)] sm:inline-flex"
              >
                <Timer size={14} /> Timer
              </Button>

              <Button
                type="button"
                variant="primary"
                onClick={() => onStartWorkout(selectedTemplate)}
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
                  <button type="button" onClick={() => { setMenuOpen(false); onOpenTimerSetup(); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)] sm:hidden">
                    Timer
                  </button>
                  <button type="button" onClick={() => { setMenuOpen(false); onEditTemplate(selectedTemplate); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
                    Editar rutina
                  </button>
                  {settings.schedulingMode === 'rotation' && !isNext && (
                    <button type="button" onClick={() => { setMenuOpen(false); updateSettings({ nextTemplateId: selectedTemplate.id }); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
                      Dejar como siguiente
                    </button>
                  )}
                  <button type="button" onClick={() => { setMenuOpen(false); onOpenAdaptAi(selectedTemplate); }} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--accent)] hover:bg-[var(--bg-inset)]">
                    Adaptar hoy con IA
                  </button>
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

          {isNext && nextSession.whisperEs && (
            <p className="text-xs text-[var(--tr-muscle-recovering)]">{nextSession.whisperEs}</p>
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
                <button type="button" onClick={() => onOpenAdaptAi(selectedTemplate)} className="cursor-pointer text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
                  Adaptar con IA
                </button>
              </div>
            </div>
          )}

          {unresolved.length === 0 && overrideCount > 0 && (
            <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-[var(--ink-soft)]">
              <span>
                {overrideCount === 1 ? '1 cambio aplicado para hoy' : `${overrideCount} cambios aplicados para hoy`}
              </span>
              <button type="button" onClick={onOpenSwap} className="cursor-pointer font-medium text-[var(--accent)] hover:underline">
                Ver cambios
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
          {isDesktop ? (
            <p className="text-sm text-[var(--ink-soft)]">Crea tu primera rutina para empezar.</p>
          ) : (
            <button type="button" onClick={onOpenMobileSheet} className="inline-flex cursor-pointer items-center gap-1 text-xl font-semibold text-[var(--ink)]">
              Entreno <ChevronDown size={18} className="text-[var(--ink-soft)]" />
            </button>
          )}
          <div className="flex items-center gap-3">
            <Button type="button" variant="primary" onClick={onNewTemplate} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm">
              <Plus size={14} /> Nueva rutina
            </Button>
            <button type="button" onClick={store.loadOptionalStarterLibrary} className="cursor-pointer whitespace-nowrap text-xs text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
              Cargar 3 rutinas base
            </button>
          </div>
        </div>
      )}

      {/* Block 2: Alive anatomical body map (0px layout shift on click) */}
      <AnatomicalBodyMap
        muscleMap={muscleMap}
        previewMuscles={previewMuscles}
        activeMuscle={isDesktop ? (desktopSelection?.muscle ?? null) : null}
        bodyModel={settings.bodyModel}
        onSelectMuscle={onSelectMuscle}
      />

      {/* Desktop cursor-anchored contextual popover (portal, zero layout shift) */}
      {isDesktop && (
        <MuscleFeelPopover
          selection={desktopSelection}
          readiness={desktopSelection ? muscleMap[desktopSelection.muscle] : null}
          onSave={onSaveMuscleFeel}
          onClose={onClearDesktopMuscle}
        />
      )}
    </div>
  );
}
