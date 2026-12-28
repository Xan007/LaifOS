import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { WeeklyPatternBalance } from '@laifos/core';
import { EASE_EDITORIAL } from '../../lib/motion';

const axes = [
  { key: 'push', label: 'Empuje', x: 0, y: -1 },
  { key: 'legs', label: 'Piernas', x: 1, y: 0 },
  { key: 'pull', label: 'Tirón', x: 0, y: 1 },
  { key: 'core', label: 'Core', x: -1, y: 0 },
] as const;

type Day = { date: Date; active: boolean };

function PracticeDays({ days }: { days: Day[] }) {
  const count = days.filter(day => day.active).length;
  if (!count) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{count === 1 ? '1 día de práctica' : count + ' días de práctica'} en las últimas 4 semanas</p>
      <div className="flex max-w-96 gap-2" aria-hidden="true">
        {[0, 7, 14, 21].map(offset => (
          <div key={offset} className="flex flex-1 gap-0.5">
            {days.slice(offset, offset + 7).map(({ date, active }) => (
              <span
                key={date.getTime()}
                title={date.toLocaleDateString('es', { day: 'numeric', month: 'long' }) + (active ? ', entrenaste' : ', sin registro')}
                className="h-5 flex-1 rounded-full"
                style={{ backgroundColor: active ? 'var(--accent)' : 'var(--line)' }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex max-w-96 justify-between text-xs text-[var(--ink-soft)]">
        <span>{days[0]?.date.toLocaleDateString('es', { day: 'numeric', month: 'short' })}</span>
        <span>Hoy</span>
      </div>
    </div>
  );
}

export function WeeklyBalanceStrip({
  balance, previous, days = [], onOpenHistory,
}: {
  balance: WeeklyPatternBalance;
  previous?: WeeklyPatternBalance;
  days?: Day[];
  onOpenHistory?: () => void;
}) {
  const reduced = useReducedMotion();
  const hasPractice = days.some(day => day.active);
  if (!balance.hasActivity && !hasPractice && !onOpenHistory) return null;
  const compare = Boolean(previous?.totalStrengthSets);
  const showRadar = balance.totalStrengthSets > 0 || compare;
  const peak = Math.max(...axes.map(({ key }) => Math.max(balance[key], previous?.[key] ?? 0)));
  const edge = Math.max(4, Math.ceil(peak / 4) * 4);
  const vertices = (data: WeeklyPatternBalance) => axes.map(({ key, x, y }) => {
    const radius = 78 * data[key] / edge;
    return { x: x * radius, y: y * radius };
  });
  const polygon = (data: WeeklyPatternBalance) => vertices(data).map(p => p.x + ',' + p.y).join(' ');

  return (
    <section aria-label="Balance semanal" className="space-y-3 border-t border-[var(--line)] pt-4 tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{showRadar ? 'Series en los últimos 7 días' : 'Tu práctica'}</h3>
        {onOpenHistory && (
          <button type="button" onClick={onOpenHistory}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
            Historial <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
        {showRadar && (
          <svg viewBox="-132 -108 264 216" aria-hidden="true" className="mx-auto w-full max-w-72 shrink-0">
            {[1, 2, 3, 4].map(i => (
              <circle key={i} r={19.5 * i} stroke="var(--line)" fill="none" />
            ))}
            <path d="M-78 0H78 M0 -78V78" stroke="var(--line)" />
            {axes.map(({ key, label, x, y }) => (
              <text key={key} x={x * 105} y={y * 94 + 4} textAnchor="middle" fontSize="12" fill="var(--ink-soft)">{label}</text>
            ))}
            {compare && previous && (
              <polygon points={polygon(previous)} fill="none" stroke="var(--ink-soft)" strokeDasharray="4 4" strokeWidth="1.6" />
            )}
            <motion.g initial={reduced ? false : { opacity: 0.4 }} animate={{ opacity: 1 }}
              transition={{ duration: 0.32, ease: EASE_EDITORIAL }} fill="var(--accent)">
              <polygon points={polygon(balance)} fillOpacity=".18" stroke="var(--accent)" strokeLinejoin="round" strokeWidth="2.5" />
              {vertices(balance).map(({ x, y }, i) => (
                <circle key={i} cx={x} cy={y} r="4" stroke="var(--bg-canvas)" strokeWidth="1.5" />
              ))}
            </motion.g>
          </svg>
        )}
        <div className="min-w-0 flex-[1_1_16rem] space-y-4">
          {showRadar && (
            <div className="max-w-96 space-y-2">
              <table className="w-full text-right text-sm">
                <thead className="text-xs text-[var(--ink-soft)]">
                  <tr>
                    <th className="text-left font-normal">Movimiento</th>
                    {compare && <th className="font-normal"><span className="mr-1 inline-block w-4 border-t-2 border-dashed align-middle" />7 anteriores</th>}
                    <th className="font-normal"><span className="mr-1 inline-block w-4 border-t-2 border-[var(--accent)] align-middle" />Últimos 7</th>
                  </tr>
                </thead>
                <tbody>
                  {axes.map(({ key, label }) => (
                    <tr key={key} className="border-b border-[var(--line)]">
                      <th scope="row" className="py-1 text-left font-normal">{label}</th>
                      {compare && <td className="text-[var(--ink-soft)]">{previous?.[key]}</td>}
                      <td className="font-medium">{balance[key]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-[var(--ink-soft)]">Cada anillo suma {edge / 4 === 1 ? '1 serie' : edge / 4 + ' series'}. El borde marca {edge}.</p>
            </div>
          )}
          {balance.mobilitySessions > 0 && (
            <p className="text-xs text-[var(--ink-soft)]">
              {balance.mobilitySessions === 1 ? '1 sesión de movilidad' : balance.mobilitySessions + ' sesiones de movilidad'} en los últimos 7 días
            </p>
          )}
          <PracticeDays days={days} />
          {!balance.hasActivity && !hasPractice && (
            <p className="text-sm text-[var(--ink-soft)]">Cuando guardes un entreno, aquí verás tus días de práctica.</p>
          )}
        </div>
      </div>
    </section>
  );
}
