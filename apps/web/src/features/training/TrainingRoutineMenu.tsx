import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MoreHorizontal } from 'lucide-react';
import {
  formatTodayEquipmentLabel,
  type TodayEquipmentSelection,
  type TrainingSettings,
  type WorkoutTemplate,
} from '@laifos/core';
import { IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function TrainingRoutineMenu({
  template,
  strengthCount,
  settings,
  todayEquipment,
  onEditTemplate,
  onOpenGentleDay,
  onOpenEquipment,
  onOpenAiVariants,
  onOpenAiCreate,
  onOpenGuide,
  onUpdateSettings,
  onRequestDeleteTemplate,
}: {
  template: WorkoutTemplate;
  strengthCount: number;
  settings: TrainingSettings;
  todayEquipment: TodayEquipmentSelection;
  onOpenGentleDay: () => void;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onOpenEquipment: () => void;
  onOpenAiVariants?: (tpl: WorkoutTemplate) => void;
  onOpenAiCreate?: () => void;
  onOpenGuide?: () => void;
  onUpdateSettings: (patch: Partial<Omit<TrainingSettings, 'id'>>) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const reduced = useReducedMotion();
  const isRotation = settings.schedulingMode === 'rotation';
  const equipmentBadge = todayEquipment !== null ? formatTodayEquipmentLabel(todayEquipment) : null;

  const run = (fn: () => void) => {
    setMenuOpen(false);
    fn();
  };

  return (
    <div className="relative flex shrink-0 items-center">
      <IconButton
        type="button"
        aria-label="Más opciones"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
        className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
      >
        <MoreHorizontal size={18} />
      </IconButton>

      <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones de entreno">
        <div className="flex min-w-52 flex-col gap-0.5 text-sm">
          <button
            type="button"
            className="min-h-11 rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]"
            onClick={() => run(() => onEditTemplate(template))}
          >
            Editar rutina
          </button>
          <button
            type="button"
            className="min-h-11 rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]"
            onClick={() =>
              run(() =>
                onEditTemplate({
                  ...template,
                  familyId: template.familyId ?? template.id,
                  id: crypto.randomUUID(),
                  name: template.name.slice(0, 106) + ' (variante)',
                  createdAt: '',
                }),
              )
            }
          >
            Crear variante manual
          </button>
          {onOpenAiVariants && (
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]"
              onClick={() => run(() => onOpenAiVariants(template))}
            >
              Variante con IA
            </button>
          )}
          {onOpenAiCreate && (
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]"
              onClick={() => run(onOpenAiCreate)}
            >
              Nueva rutina con IA
            </button>
          )}
          <button
            type="button"
            className="min-h-11 rounded-xl px-3 text-left hover:bg-[var(--bg-inset)]"
            onClick={() => run(onOpenGentleDay)}
          >
            Día suave o descanso
          </button>
          <button
            type="button"
            onClick={() => run(onOpenEquipment)}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
          >
            <span>Equipo de hoy</span>
            {equipmentBadge && (
              <span className="max-w-28 truncate text-[11px] font-medium text-[var(--accent)]">
                {equipmentBadge}
              </span>
            )}
          </button>
          {onOpenGuide && (
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 text-left text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              onClick={() => run(onOpenGuide)}
            >
              ¿Por dónde empiezo?
            </button>
          )}

          {strengthCount > 1 && (
            <button
              type="button"
              role="switch"
              aria-checked={isRotation}
              onClick={() => {
                triggerHaptic('selection');
                onUpdateSettings({ schedulingMode: isRotation ? 'free' : 'rotation' });
              }}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
            >
              <span>Rotación</span>
              <span
                aria-hidden="true"
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  isRotation ? 'bg-[var(--accent)]' : 'bg-[var(--bg-inset)]'
                }`}
              >
                <motion.span
                  initial={false}
                  animate={{ x: isRotation ? 16 : 0 }}
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className={`block size-4 rounded-full ${
                    isRotation ? 'bg-[var(--accent-ink)]' : 'bg-[var(--ink-faint)]'
                  }`}
                />
              </span>
            </button>
          )}

          <div className="my-1 border-t border-[var(--line)]" />

          <button
            type="button"
            onClick={() => run(() => onRequestDeleteTemplate(template))}
            className="cursor-pointer rounded-xl px-3 py-2 text-left font-medium text-[var(--tr-muscle-pain)] transition-colors hover:bg-[var(--bg-inset)]"
          >
            Borrar rutina
          </button>
        </div>
      </Popover>
    </div>
  );
}
