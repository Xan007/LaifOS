import { ArrowUpRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { NativeTarget } from '../../../config/releases';

export function PlatformIcon({ target, size = 25 }: { target: NativeTarget; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      {target === 'windows' ? (
        <path d="M2 2h9.25v9.25H2zM12.75 2H22v9.25h-9.25zM2 12.75h9.25V22H2zM12.75 12.75H22V22h-9.25z" />
      ) : (
        <>
          <path
            fillRule="evenodd"
            d="M1 18.5a11 11 0 0 1 22 0H1ZM7 13a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 1 0 7 13Zm10 0a1.1 1.1 0 1 0 0 2.2A1.1 1.1 0 1 0 17 13Z"
          />
          <path stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" d="m5 5 3 5m11-5-3 5" />
        </>
      )}
    </svg>
  );
}

export function PlatformBadge({
  target,
  local,
  open,
}: {
  target: NativeTarget;
  local: boolean;
  open: () => void;
}) {
  const reduce = useReducedMotion();
  const pc = target === 'windows';
  return (
    <motion.button
      type="button"
      onClick={open}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      whileHover={reduce ? undefined : { y: -1 }}
      transition={{ duration: 0.15 }}
      className="group relative grid min-h-20 cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-[18px] border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 text-left hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] sm:py-4"
    >
      <PlatformIcon target={target} />
      <span className="text-[14px] font-semibold tracking-tight">
        LaifOS para {pc ? 'PC' : 'Android'}
        <span className="block text-xs font-normal text-[var(--ink-soft)]">
          {pc ? 'Windows 10/11' : 'Android APK'}
        </span>
      </span>
      <ArrowUpRight className="size-4 text-[var(--ink-soft)] motion-safe:transition-transform motion-safe:group-hover:translate-x-[3px]" />
      <span className="col-span-3 mt-2 text-balance text-xs leading-[1.45] text-[var(--ink-soft)]">
        {pc
          ? 'Liviana, con atajo rápido y tu entidad en el escritorio.'
          : 'Widget, avisos sin servidor y gesto atrás nativo.'}
      </span>
      {local && (
        <span className="absolute -top-2.5 right-4 rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]">
          Para este equipo
        </span>
      )}
    </motion.button>
  );
}
