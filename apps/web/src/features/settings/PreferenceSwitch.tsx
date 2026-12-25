import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import './settings.css';

export function PreferenceSwitch({
  label,
  on,
  toggle,
}: {
  label: string;
  on: boolean;
  toggle: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => {
        triggerHaptic('selection');
        toggle();
      }}
      className="preference-switch"
    >
      {label}
      <span aria-hidden="true" className="preference-switch-track">
        <motion.i
          className="preference-switch-thumb"
          initial={false}
          animate={{ x: on ? 18 : 0 }}
          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
        />
      </span>
    </button>
  );
}
