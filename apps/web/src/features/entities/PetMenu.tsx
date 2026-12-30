import { motion, useReducedMotion, LayoutGroup } from 'motion/react';
import { useId } from 'react';
import { Heart, ArrowUp, Compass, Moon, Sun, MessagesSquare, EyeOff, ExternalLink, Pencil } from 'lucide-react';
import type { EntityProfile, RuntimeEngine } from '@laifos/entities';
import { SegmentedControl } from '../../components/ui/Controls';

export function PetSegments<T extends string>({
  label,
  items,
  value,
  change,
}: {
  label: string;
  items: readonly (readonly [T, string])[];
  value: string;
  change: (v: T) => void;
}) {
  const id = useId(),
    reduced = useReducedMotion();
  return (
    <LayoutGroup id={id}>
      <SegmentedControl className="pet-segments" aria-label={label}>
        {items.map(([key, text]) => (
          <button type="button" key={key} aria-pressed={value === key} onClick={() => change(key)}>
            {value === key && (
              <motion.i
                layoutId={reduced ? undefined : 'choice'}
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
              />
            )}
            <span>{text}</span>
          </button>
        ))}
      </SegmentedControl>
    </LayoutGroup>
  );
}
export function PetMenu({
  profile,
  engine,
  close,
  hide,
  open,
  talk,
  askGuide,
  desktop,
  resize,
  changeMode,
  sleep,
}: {
  profile: EntityProfile;
  engine: RuntimeEngine;
  close: () => void;
  hide: () => void;
  open: () => void;
  talk: () => void;
  askGuide?: () => void;
  desktop?: (action: 'quick' | 'open') => void;
  resize?: (scale: EntityProfile['scale']) => void;
  changeMode: (mode: EntityProfile['movementMode']) => void;
  sleep?: (v: boolean) => void;
}) {
  const reduced = useReducedMotion();
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const actions = [
    ['Acariciar', Heart, () => engine.pet()],
    ['Saltar', ArrowUp, () => engine.jump()],
    [
      engine.sleeping ? 'Despertar' : 'Dormir',
      engine.sleeping ? Sun : Moon,
      () => {
        engine.sleeping = !engine.sleeping;
        sleep?.(engine.sleeping);
      },
    ],
    ['Hablar', MessagesSquare, talk],
  ] as const;
  return (
    <>
      <div className="pet-heading">
        <strong>{profile.name}</strong>
        {engine.sleeping && <small>Durmiendo</small>}
        <button title="Ocultar hoy" aria-label="Ocultar hoy" onClick={run(hide)}>
          <EyeOff size={15} />
        </button>
      </div>
      <div className="pet-actions">
        {actions.map(([label, Icon, action]) => (
          <motion.button key={label} whileTap={reduced ? undefined : { scale: 0.95 }} onClick={run(action)}>
            <Icon size={17} />
            {label}
          </motion.button>
        ))}
      </div>
      <PetSegments
        label="Movimiento"
        items={
          [
            ['wander', 'Libre'],
            ['perch', 'Posarse'],
            ['stationary', 'Quieto'],
          ] as const
        }
        value={engine.mode}
        change={changeMode}
      />
      {resize && (
        <PetSegments
          label="Tamaño"
          items={
            [
              ['sm', 'Chico'],
              ['md', 'Medio'],
              ['lg', 'Grande'],
            ] as const
          }
          value={profile.scale}
          change={resize}
        />
      )}
      <div className="pet-tools">
        {desktop && (
          <>
            <button onClick={run(() => desktop('quick'))}>Entrada rápida</button>
            <button title="Abrir LaifOS" aria-label="Abrir LaifOS" onClick={run(() => desktop('open'))}>
              <ExternalLink size={16} />
            </button>
          </>
        )}
        {askGuide && (
          <button onClick={run(askGuide)}>
            <Compass size={14} />
            ¿Qué hacemos?
          </button>
        )}
        <button onClick={run(open)}>
          <Pencil size={14} />
          {desktop ? 'Estudio' : 'Editar en Estudio'}
        </button>
      </div>
    </>
  );
}
