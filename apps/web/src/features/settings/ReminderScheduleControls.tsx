import { Minus, Plus } from 'lucide-react';
import { Button, Chip, SegmentedControl } from '../../components/ui/Controls';
import { DEFAULT_REMINDER_MESSAGE, type ReminderConfig, type ReminderMode } from '../reminders/pushClient';

const MODE_OPTIONS: readonly { id: ReminderMode; label: string }[] = [
  { id: 'inactivity', label: 'Solo si llevo días sin entrar' },
  { id: 'daily', label: 'Todos los días' },
  { id: 'both', label: 'Ambos' },
];

const INACTIVITY_OPTIONS = [2, 3, 5, 7] as const;

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function ReminderScheduleControls({
  config,
  isLocalNative,
  persistLocal,
  applyPatch,
}: {
  config: ReminderConfig;
  isLocalNative: boolean;
  persistLocal: (patch: Partial<ReminderConfig>) => ReminderConfig;
  applyPatch: (patch: Partial<ReminderConfig>) => Promise<void>;
}) {
  return (
    <>
      <div className="space-y-3 border-t border-[var(--line)] pt-5">
        <span className="block text-sm font-medium text-[var(--ink)]">Cuándo avisar</span>
        <SegmentedControl aria-label="Modo de recordatorios" className="flex flex-wrap gap-1.5">
          {MODE_OPTIONS.map((item) => (
            <Chip
              key={item.id}
              type="button"
              aria-pressed={config.mode === item.id}
              onClick={() => void applyPatch({ mode: item.id })}
              className="cursor-pointer rounded-full px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
            >
              {item.label}
            </Chip>
          ))}
        </SegmentedControl>
      </div>

      {(config.mode === 'inactivity' || config.mode === 'both') && (
        <div className="space-y-3 border-t border-[var(--line)] pt-5">
          <span className="block text-sm font-medium text-[var(--ink)]">Días sin entrar antes del aviso</span>
          <div className="flex flex-wrap gap-2">
            {INACTIVITY_OPTIONS.map((days) => (
              <Chip
                key={days}
                type="button"
                aria-pressed={config.inactivityDays === days}
                onClick={() => void applyPatch({ inactivityDays: days })}
                className="cursor-pointer rounded-full px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
              >
                {days} días
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Hora tranquila preferida</span>
          <span className="block text-xs text-[var(--ink-soft)]">
            Según la zona horaria de este dispositivo ({Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}).
          </span>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-1">
          <Button
            type="button"
            variant="quiet"
            aria-label="Restar una hora"
            onClick={() => void applyPatch({ preferredHour: (config.preferredHour + 23) % 24 })}
            className="grid size-8 place-items-center rounded-full p-0 text-[var(--ink)]"
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="min-w-14 text-center text-sm font-medium tabular-nums text-[var(--ink)]">
            {formatHour(config.preferredHour)}
          </span>
          <Button
            type="button"
            variant="quiet"
            aria-label="Sumar una hora"
            onClick={() => void applyPatch({ preferredHour: (config.preferredHour + 1) % 24 })}
            className="grid size-8 place-items-center rounded-full p-0 text-[var(--ink)]"
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--line)] pt-5">
        <label htmlFor="reminder-custom-message" className="block text-sm font-medium text-[var(--ink)]">
          Mensaje discreto{isLocalNative && ' (evita datos personales)'}
        </label>
        <input
          id="reminder-custom-message"
          type="text"
          maxLength={120}
          placeholder={DEFAULT_REMINDER_MESSAGE}
          value={config.customMessage}
          onChange={(e) => persistLocal({ customMessage: e.target.value })}
          onBlur={() =>
            void applyPatch({ customMessage: config.customMessage.trim() || DEFAULT_REMINDER_MESSAGE })
          }
          className="h-11 w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        />
      </div>
    </>
  );
}
