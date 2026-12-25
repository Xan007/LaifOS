import NumberFlow from '@number-flow/react';
import { motion, useReducedMotion } from 'motion/react';
import type { WeeklyPatternBalance, WeeklyPatternKey } from '@laifos/core';
import { EASE_EDITORIAL } from '../../lib/motion';

const PATTERN_ROWS: ReadonlyArray<{ key: WeeklyPatternKey; label: string }> = [
  { key: 'push', label: 'Empuje' },
  { key: 'pull', label: 'Tirón' },
  { key: 'legs', label: 'Pierna' },
  { key: 'core', label: 'Core' },
];

export function WeeklyBalanceStrip({ balance }: { balance: WeeklyPatternBalance }) {
  const reduced = useReducedMotion();

  if (!balance.hasActivity) return null;

  if (balance.totalStrengthSets === 0) {
    return (
      <section aria-label="Balance semanal" className="border-t border-[var(--line)] pt-3">
        <p className="text-xs tabular-nums text-[var(--ink-faint)]">
          {balance.mobilitySessions === 1
            ? '1 sesión de movilidad en los últimos 7 días'
            : `${balance.mobilitySessions} sesiones de movilidad en los últimos 7 días`}
        </p>
      </section>
    );
  }

  const maxSets = Math.max(1, balance.push, balance.pull, balance.legs, balance.core);

  return (
    <section aria-label="Balance semanal" className="space-y-2.5 border-t border-[var(--line)] pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-medium text-[var(--ink-faint)]">Series en los últimos 7 días</h3>
        {balance.mobilitySessions > 0 && (
          <span className="text-xs tabular-nums text-[var(--ink-faint)]">
            {balance.mobilitySessions === 1
              ? '1 sesión de movilidad'
              : `${balance.mobilitySessions} sesiones de movilidad`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
        {PATTERN_ROWS.map((row) => {
          const count = balance[row.key];
          const scale = count > 0 ? Math.max(0.08, count / maxSets) : 0;
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[var(--ink-soft)]">{row.label}</span>
                <span className="font-medium tabular-nums text-[var(--ink)]">
                  <NumberFlow value={count} />
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: scale }}
                  transition={{ duration: 0.36, ease: EASE_EDITORIAL }}
                  style={{ transformOrigin: '0% 50%' }}
                  className="h-full w-full rounded-full bg-[var(--accent)]"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
