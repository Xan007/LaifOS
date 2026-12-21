import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

export function CheckToggle({
  disabled,
  checked,
  change,
  children,
}: {
  disabled?: boolean;
  checked: boolean;
  change: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      role="checkbox"
      aria-checked={checked}
      onClick={() => change(!checked)}
      className="my-2 min-h-11 inline-flex cursor-pointer items-center gap-2 rounded-lg text-left text-xs text-[var(--ink-soft)]"
    >
      <span className="grid size-5 shrink-0 place-items-center rounded-md border border-[var(--line)] bg-[var(--bg-inset)] text-[var(--accent)]">
        {checked && <Check size={14} />}
      </span>
      {children}
    </button>
  );
}
