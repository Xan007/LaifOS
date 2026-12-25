import { BatteryLow, Moon, Wind } from 'lucide-react';
import { TrainingSheet } from './TrainingSheet';

export function GentleDayOptions({
  onLightSession,
  onMobility,
  onRestDay,
  onClose,
}: {
  onLightSession: () => void;
  onMobility: () => void;
  onRestDay: () => void;
  onClose: () => void;
}) {
  return (
    <div className="training-scope flex flex-col divide-y divide-[var(--line)]">
      <button
        type="button"
        onClick={() => {
          onLightSession();
          onClose();
        }}
        className="flex cursor-pointer items-start gap-3 py-3.5 text-left transition-colors hover:opacity-85"
      >
        <BatteryLow size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-[var(--ink)]">
            Poca energía — Versión corta (~10 min)
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Solo para hoy: máximo 2 series y menos repeticiones, sin tocar tu rutina.
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={() => {
          onMobility();
          onClose();
        }}
        className="flex cursor-pointer items-start gap-3 py-3.5 text-left transition-colors hover:opacity-85"
      >
        <Wind size={18} className="mt-0.5 shrink-0 text-[var(--ink-soft)]" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-[var(--ink)]">
            Soltar el cuerpo — Movilidad (6 min)
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Sin sumar fatiga muscular ni mover tu rotación.
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={() => {
          onRestDay();
          onClose();
        }}
        className="flex cursor-pointer items-start gap-3 py-3.5 text-left transition-colors hover:opacity-85"
      >
        <Moon size={18} className="mt-0.5 shrink-0 text-[var(--ink-soft)]" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-[var(--ink)]">
            Hoy prefiero descansar
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Activa un día de descanso solo para hoy. Mañana vuelve a la normalidad.
          </p>
        </div>
      </button>
    </div>
  );
}

export function GentleDaySheet(props: {
  onLightSession: () => void;
  onMobility: () => void;
  onRestDay: () => void;
  onClose: () => void;
}) {
  return (
    <TrainingSheet title="¿Cómo te sientes hoy?" close={props.onClose} size="sm">
      <GentleDayOptions {...props} />
    </TrainingSheet>
  );
}
