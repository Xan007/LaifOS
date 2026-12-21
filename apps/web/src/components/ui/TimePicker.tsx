import { IconButton, Chip } from './Controls';
import { useState } from 'react';
import { Clock, Minus, Plus } from 'lucide-react';

const presets = ['09:00', '15:00', '21:00'];
const pad = (value: number) => String(value).padStart(2, '0');

export function TimePicker({ value, change }: { value?: string; change: (time?: string) => void }) {
  const [custom, setCustom] = useState(!!value && !presets.includes(value));
  const [hour, minute] = (value ?? '09:00').split(':').map(Number);

  function stepper(label: string, number: number, step: number, limit: number, update: (n: number) => void) {
    return (
      <div className="flex items-center">
        <IconButton
          type="button"
          aria-label={'Restar ' + label}
          onClick={() => update((number + limit - step) % limit)}
          variant="stepper"
        >
          <Minus size={16} />
        </IconButton>
        <span className="w-11 text-center text-base font-semibold tabular-nums">{pad(number)}</span>
        <IconButton
          type="button"
          aria-label={'Sumar ' + label}
          onClick={() => update((number + step) % limit)}
          variant="stepper"
        >
          <Plus size={16} />
        </IconButton>
      </div>
    );
  }

  return (
    <fieldset>
      <legend className="mb-1 flex items-center gap-2">
        <Clock size={14} />
        Recordatorio
      </legend>
      <div className="flex gap-1.5 sm:gap-2">
        {['Sin hora', ...presets, 'Otra'].map((time) => (
          <Chip
            type="button"
            key={time}
            aria-pressed={time === 'Otra' ? custom : !custom && time === (value ?? 'Sin hora')}
            onClick={() => {
              setCustom(time === 'Otra');
              change(time === 'Sin hora' ? undefined : time === 'Otra' ? (value ?? '09:00') : time);
            }}
            className="h-11 flex-1 rounded-xl text-xs tabular-nums hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]"
          >
            {time}
          </Chip>
        ))}
      </div>
      {custom && (
        <div className="mt-2 flex items-center justify-evenly">
          {stepper('hora', hour, 1, 24, (n) => change(pad(n) + ':' + pad(minute)))}
          <span>:</span>
          {stepper('minutos', minute, 5, 60, (n) => change(pad(hour) + ':' + pad(n)))}
        </div>
      )}
    </fieldset>
  );
}
