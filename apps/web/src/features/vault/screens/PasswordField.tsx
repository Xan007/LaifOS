import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { vaultEase, vaultMotion } from '../../../lib/motion';

function getStrengthLevel(value: string): 0 | 1 | 2 | 3 {
  if (!value) return 0;
  if (new Set(value).size < 5 || /^(password|contraseña|123456|qwerty)/i.test(value)) return 1;
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  const variety =
    Number(/[a-z]/.test(value)) +
    Number(/[A-Z]/.test(value)) +
    Number(/\d/.test(value)) +
    Number(/[^a-zA-Z0-9]/.test(value));
  if (variety >= 2 && value.length >= 8) score += 1;
  return Math.min(3, Math.max(1, score)) as 1 | 2 | 3;
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  autoFocus,
  disabled,
  invalid = false,
  shakeKey = 0,
  onTypePulse,
  showStrength = false,
  matched = null,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  shakeKey?: number;
  /** Called on user input without exposing the password or its length. */
  onTypePulse?: () => void;
  /** Renders 3 calm matte strength strokes (for new vault passwords). */
  showStrength?: boolean;
  /** Shows a subtle real-time check when confirm password matches. */
  matched?: boolean | null;
}) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const reduce = useReducedMotion();
  const lastShakeRef = useRef(shakeKey);
  const shouldShake = shakeKey > 0 && shakeKey !== lastShakeRef.current;

  useEffect(() => {
    if (shakeKey > 0) lastShakeRef.current = shakeKey;
  }, [shakeKey]);

  const strength = showStrength ? getStrengthLevel(value) : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-[var(--ink-soft)]">
          {label}
        </label>
        {caps && <span role="status" className="text-xs text-[var(--ink-soft)]">Bloq Mayús activo</span>}
        {showStrength && !!strength && <span className="text-xs text-[var(--ink-soft)]">
          {['', 'Débil', 'Media', 'Alta'][strength]}
        </span>}
        {showStrength && (
          <span
            className="flex items-center gap-1.5"
            aria-hidden="true"
          >
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className="h-[3px] w-5 rounded-full transition-[background-color,opacity] duration-200"
                style={{
                  backgroundColor:
                    step <= strength
                      ? strength === 3
                        ? 'var(--accent)'
                        : 'var(--ink-soft)'
                      : 'var(--line)',
                  opacity: step <= strength ? (strength === 1 ? 0.55 : strength === 2 ? 0.78 : 0.95) : 0.85,
                }}
              />
            ))}
          </span>
        )}
      </div>

      <motion.div
        animate={
          shouldShake && !reduce
            ? { x: [-6, 6, -4, 4, 0], transition: vaultMotion.shake.transition }
            : { x: 0 }
        }
        className="relative flex items-center"
      >
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => {
            onTypePulse?.();
            onChange(event.target.value);
          }}
          onKeyDown={e => setCaps(e.getModifierState('CapsLock'))}
          onKeyUp={e => setCaps(e.getModifierState('CapsLock'))}
          onBlur={() => setCaps(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          style={{
            borderColor: invalid
              ? 'var(--danger)'
              : 'var(--line)',
          }}
          className="access-input h-12 w-full rounded-[14px] border bg-[var(--bg-elevated)] pl-4 pr-12 text-base focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-[border-color,background-color] duration-150 disabled:opacity-60"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          <AnimatePresence initial={false}>
            {matched === true && (
              <motion.span
                key="match"
                initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                transition={{ duration: 0.16, ease: vaultEase }}
                aria-label="Las contraseñas coinciden"
                className="grid size-7 place-items-center text-[var(--accent)]"
              >
                <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[10px] text-[var(--ink-soft)] transition-[background-color,color] duration-150 hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={visible ? 'off' : 'on'}
                initial={{ opacity: 0, scale: reduce ? 1 : 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: reduce ? 1 : 0.9 }}
                transition={{ duration: 0.12, ease: vaultEase }}
                className="grid place-items-center"
              >
                {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
