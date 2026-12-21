import { Choice } from '../../components/ui/Choice';
import { useState } from 'react';
import { Toggle } from './Toggle';
import { EntityTrigger, type EntityProfile } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
const occasions = {
  'app:unlocked': 'Al entrar',
  'habit:positive': 'Al marcar un hábito positivo',
  'plan:step_done': 'Al completar un paso',
  'plan:completed': 'Al terminar un plan',
  'journal:saved': 'Al guardar en Diario',
  touch: 'Al acariciar',
  poke: 'Al tocar',
  ambient: 'De vez en cuando',
  annoyed: 'Al tocar varias veces',
};
const options = {
  scale: ['Tamaño', { sm: 'Pequeño', md: 'Mediano', lg: 'Grande' }],
  movementMode: [
    'Movimiento',
    {
      wander: 'Caminar libre',
      perch: 'Posarse',
      stationary: 'Quieto',
    },
  ],
  autonomyLevel: ['Actividad', { quiet: 'Tranquila', balanced: 'Equilibrada', lively: 'Activa' }],
} as const;
export function Personality({
  value: p,
  set,
}: {
  value: EntityProfile;
  set: (profile: EntityProfile) => void;
}) {
  const [trigger, choose] = useState<EntityTrigger>('touch');
  function choice(key: keyof typeof options) {
    return (
      <fieldset key={key}>
        <legend>{options[key][0]}</legend>
        <div className="es-line">
          {Object.entries(options[key][1]).map(([id, title]) => (
            <Button key={id} aria-pressed={p[key] === id} onClick={() => set({ ...p, [key]: id })}>
              {title}
            </Button>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <div className="es-grid es-form">
      <div>
        <label>
          Nombre
          <input maxLength={60} value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} />
        </label>
        {choice('scale')}
        {choice('movementMode')}{' '}
        <Toggle active={p.active} set={(active) => set({ ...p, active })}>
          Mostrar en LaifOS
        </Toggle>
        <details>
          <summary>Actividad y modo Despejar</summary>
          {choice('autonomyLevel')}{' '}
          <Toggle active={!p.respectDespejar} set={(sleep) => set({ ...p, respectDespejar: !sleep })}>
            Dormir en modo Despejar
          </Toggle>
        </details>
      </div>
      <div>
        <strong>Frases</strong>
        <label>
          Cuándo habla
          <Choice label="Cuándo habla" value={trigger} change={choose}
            items={EntityTrigger.options.map(value => ({ value, label: occasions[value] }))} />
        </label>
        <label>
          Una frase por línea
          <textarea
            placeholder="Déjalo vacío si prefieres silencio"
            rows={4}
            value={p.dialogues.find((d) => d.trigger === trigger)?.lines.join('\n') ?? ''}
            onChange={(e) =>
              set({
                ...p,
                dialogues: [
                  ...p.dialogues.filter((d) => d.trigger !== trigger),
                  {
                    trigger,
                    lines: e.target.value
                      .split('\n')
                      .slice(0, 12)
                      .map((line) => line.slice(0, 120)),
                  },
                ],
              })
            }
          />
        </label>
      </div>
    </div>
  );
}
