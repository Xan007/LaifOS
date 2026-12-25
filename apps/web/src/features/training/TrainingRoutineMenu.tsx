import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import type { TrainingSettings, WorkoutTemplate } from '@laifos/core';
import { IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';

export function TrainingRoutineMenu({
  template,
  isMobility,
  isNext,
  strengthCount,
  settings,
  onEditTemplate,
  onOpenWarmup,
  onOpenEquipment,
  onOpenTimerSetup,
  onOpenHistory,
  onStartFreeSession,
  onOpenAdaptAi,
  onUpdateSettings,
  onRequestDeleteTemplate,
}: {
  template: WorkoutTemplate;
  isMobility: boolean;
  isNext: boolean;
  strengthCount: number;
  settings: TrainingSettings;
  onEditTemplate: (tpl: WorkoutTemplate) => void;
  onOpenWarmup: () => void;
  onOpenEquipment: () => void;
  onOpenTimerSetup: () => void;
  onOpenHistory: () => void;
  onStartFreeSession: () => void;
  onOpenAdaptAi: (tpl: WorkoutTemplate) => void;
  onUpdateSettings: (patch: Partial<Omit<TrainingSettings, 'id'>>) => void;
  onRequestDeleteTemplate: (tpl: WorkoutTemplate) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isRotation = settings.schedulingMode === 'rotation';

  const run = (fn: () => void) => {
    setMenuOpen(false);
    fn();
  };

  return (
    <div className="relative shrink-0">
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
        <div className="flex min-w-52 flex-col gap-0.5 text-xs">
          <button type="button" onClick={() => run(() => onEditTemplate(template))} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
            Editar rutina
          </button>
          {!isMobility && (
            <button type="button" onClick={() => run(onOpenWarmup)} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
              Editar calentamiento
            </button>
          )}
          <button type="button" onClick={() => run(onOpenEquipment)} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
            Equipo de hoy
          </button>
          <button type="button" onClick={() => run(onOpenTimerSetup)} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
            Timer libre
          </button>
          {strengthCount > 1 && (
            <button
              type="button"
              onClick={() => run(() => onUpdateSettings({ schedulingMode: isRotation ? 'free' : 'rotation' }))}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              <span>Modo rotación</span>
              <span className="text-[11px] text-[var(--ink-faint)]">{isRotation ? 'Sí' : 'No'}</span>
            </button>
          )}
          <button type="button" onClick={() => run(onOpenHistory)} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]">
            Historial
          </button>
          <div className="my-1 border-t border-[var(--line)]" />
          <button type="button" onClick={() => run(onStartFreeSession)} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
            Sesión libre
          </button>
          {!isMobility && isRotation && !isNext && (
            <button type="button" onClick={() => run(() => onUpdateSettings({ nextTemplateId: template.id }))} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
              Dejar como siguiente
            </button>
          )}
          {!isMobility && (
            <button type="button" onClick={() => run(() => onOpenAdaptAi(template))} className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--accent)] hover:bg-[var(--bg-inset)]">
              Adaptar hoy con IA
            </button>
          )}
          <button
            type="button"
            onClick={() => run(() => onUpdateSettings({ bodyModel: settings.bodyModel === 'female' ? 'male' : 'female' }))}
            className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            Silueta: {settings.bodyModel === 'female' ? 'Femenina' : 'Masculina'}
          </button>
          <div className="my-1 border-t border-[var(--line)]" />
          <button
            type="button"
            onClick={() => run(() => onRequestDeleteTemplate(template))}
            className="cursor-pointer rounded-xl px-3 py-2 text-left font-medium text-[var(--tr-muscle-pain)] hover:bg-[var(--bg-inset)]"
          >
            Borrar rutina
          </button>
        </div>
      </Popover>
    </div>
  );
}
