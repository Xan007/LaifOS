import { useState } from 'react';
import { burnedDatesSet, shiftCivilDate } from '@laifos/core';
import { ChevronDown, Flame, Plus } from 'lucide-react';
import { civil, local } from '../schedule/calendar';
import { HabitWeekStrip } from './HabitWeekStrip';
import {
  color,
  generationOrderLabel,
  growthFor,
  leafFor,
  leafTone,
  partitionLeavesByGeneration,
} from './leaves';
import type { LeafTarget } from './LeafEditPopover';
import { species } from './species';
import type { Habit } from './types';

interface Props {
  habit: Habit;
  onOpenLeaf: (target: LeafTarget) => void;
}

const INITIAL_ROWS = 12;

const formatShort = (day: string) =>
  new Date(day).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

const formatCivilShort = (dayCivil: string) =>
  local(dayCivil).toLocaleDateString('es', { day: 'numeric', month: 'short' });

export function HabitHistoryPanel({ habit, onOpenLeaf }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [openGenId, setOpenGenId] = useState<string | null>(null);

  const todayCivil = civil();
  const { matureDates } = growthFor(habit);
  const { current, archived } = partitionLeavesByGeneration(habit);
  const burnedSet = burnedDatesSet(habit);
  const activeCurrentRev = [...current]
    .filter((entry) => !burnedSet.has(civil(new Date(entry.date))))
    .reverse();
  const visibleCurrent = showAll ? activeCurrentRev : activeCurrentRev.slice(0, INITIAL_ROWS);
  const burnedRev = [...(habit.burnedLeaves ?? [])].reverse();
  const archivedRev = [...archived].reverse();

  const openDay = (day: string, anchor: Element) => {
    if (leafFor(habit.log[day])) onOpenLeaf({ date: day, anchor });
    else onOpenLeaf({ defaultCivilDate: civil(new Date(day)), anchor });
  };

  const renderLeafRow = ({ date, type }: { date: string; type: 'full' | 'minimal' }) => (
    <button
      key={date}
      type="button"
      onClick={(e) => onOpenLeaf({ date, anchor: e.currentTarget })}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-[var(--bg-inset)]"
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color(habit, type) }} aria-hidden="true" />
      <span className="shrink-0 text-[var(--ink)]">{formatShort(date)}</span>
      <span className="grow truncate text-[var(--ink-soft)]">{habit.leafNotes?.[date]}</span>
      <span className="shrink-0 text-[var(--ink-faint)]">
        {habit.pendingReviews?.[date] ? 'Por verificar' : matureDates.has(date) ? 'Mínima madura' : type === 'full' ? 'Completa' : 'Mínima'}
      </span>
    </button>
  );

  return (
    <div data-no-swipe="true" className="space-y-4 pt-3 text-xs text-[var(--ink-soft)]">
      <HabitWeekStrip habit={habit} burnedSet={burnedSet} onSelectDay={openDay} />

      {burnedRev.length > 0 && (
        <div className="border-t border-[var(--line)] pt-3">
          <p className="mb-2 text-[11px] font-medium text-[var(--ink-faint)]">
            Hojas caídas por meta semanal
          </p>
          <ul className="space-y-2">
            {burnedRev.map((burn) => {
              const weekEndCivil = shiftCivilDate(burn.weekStart, 6);
              const fallbackDay = weekEndCivil <= todayCivil ? weekEndCivil : todayCivil;
              return (
                <li
                  key={burn.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[oklch(0.64_0.12_45/0.6)] py-1 pl-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="flex items-center gap-1.5 text-[var(--ink)]">
                      <Flame size={12} className="shrink-0 text-[oklch(0.62_0.14_42)]" aria-hidden="true" />
                      <span>Semana del {formatCivilShort(burn.weekStart)} ({burn.completed} de {burn.target})</span>
                    </p>
                    <p className="text-[11px] text-[var(--ink-soft)]">
                      Cayó la hoja del {formatCivilShort(burn.burnedDate)}. Tu árbol conservó su etapa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => onOpenLeaf({ defaultCivilDate: fallbackDay, anchor: e.currentTarget })}
                    className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Plus size={12} />
                    <span>Registrar día</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="border-t border-[var(--line)] pt-3">
        <div className="mb-1 flex items-center justify-between px-2">
          <span className="text-[11px] font-medium text-[var(--ink-faint)]">
            Hojas registradas ({activeCurrentRev.length})
          </span>
          <button
            type="button"
            onClick={(e) => onOpenLeaf({ anchor: e.currentTarget })}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <Plus size={12} />
            <span>Otro día</span>
          </button>
        </div>
        {visibleCurrent.map(renderLeafRow)}
        {!activeCurrentRev.length && (
          <p className="px-2 py-2 text-[var(--ink-faint)]">Aún no hay hojas en este árbol.</p>
        )}
        {activeCurrentRev.length > INITIAL_ROWS && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="mt-1 min-h-9 w-full cursor-pointer rounded-xl text-center text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {showAll ? 'Mostrar menos' : `Ver todas (${activeCurrentRev.length})`}
          </button>
        )}
      </div>

      {archivedRev.length > 0 && (
        <div className="space-y-1 border-t border-[var(--line)] pt-3">
          <p className="px-2 pb-1 text-[11px] font-medium text-[var(--ink-faint)]">Árboles anteriores</p>
          {archivedRev.map(({ generation, index, leaves: genLeaves }) => {
            const open = openGenId === generation.id;
            return (
              <div key={generation.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenGenId(open ? null : generation.id)}
                  className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-xl px-2 text-left hover:bg-[var(--bg-inset)]"
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: leafTone(generation.fullLeafHue) }} aria-hidden="true" />
                  <span className="font-medium text-[var(--ink)]">
                    {generationOrderLabel(index + 1)}, {species[generation.species].name}
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums">
                    {generation.leafCount} {generation.leafCount === 1 ? 'hoja' : 'hojas'}
                  </span>
                  <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="pl-2">
                    {generation.note && <p className="px-2 py-1 text-xs italic text-[var(--ink-soft)]">«{generation.note}»</p>}
                    {[...genLeaves].reverse().map(renderLeafRow)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
