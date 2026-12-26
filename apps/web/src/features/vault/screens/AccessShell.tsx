import { type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { vaultEase } from '../../../lib/motion';

export function AccessShell({
  centered, existing,
  theme,
  onToggleTheme,
  children,
}: {
  centered?: boolean;
  existing?: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const isDark = theme === 'dark';

  return (
    <div className="relative flex min-h-[calc(100svh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col">
      {/* Sober top bar: wordmark left, discreet theme toggle right */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between pt-2">
        <span aria-hidden={centered} className={(centered ? 'invisible ' : '') + "text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] select-none"}>
          LaifOS
        </span>

        {existing && (
          <button
            type="button"
            className="ml-auto min-h-11 cursor-pointer rounded-xl px-2 text-xs font-medium hover:underline"
            onClick={existing}
          >
            Ya tengo una bóveda
          </button>
        )}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          title={isDark ? 'Tema claro' : 'Tema oscuro'}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] transition-[background-color,color] duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ opacity: 0, rotate: reduce ? 0 : -20, scale: reduce ? 1 : 0.9 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: reduce ? 0 : 20, scale: reduce ? 1 : 0.9 }}
              transition={{ duration: 0.16, ease: vaultEase }}
              className="grid place-items-center"
            >
              {isDark ? (
                <Sun className="size-3.5" aria-hidden="true" />
              ) : (
                <Moon className="size-3.5" aria-hidden="true" />
              )}
            </motion.span>
          </AnimatePresence>
          <span>{isDark ? 'Claro' : 'Oscuro'}</span>
        </button>
      </header>

      {/* Keep the access form narrow and give the platform badges a wider row. */}
      <div
        className={`relative z-10 mx-auto flex w-full flex-1 flex-col justify-center ${existing ? 'max-w-[540px] py-5 sm:pb-12' : 'max-w-[400px] py-6 pb-12 sm:py-10'}`}
      >
        {children}
      </div>
    </div>
  );
}
