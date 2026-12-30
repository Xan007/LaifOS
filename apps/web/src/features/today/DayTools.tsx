import { useState } from 'react';
import { CalendarRange, ChevronRight, GraduationCap, MapPin, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { Stage } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { staggerDelay, vaultEase } from '../../lib/motion';
import { formatDurationUntil, formatRemaining, getLiveSchedule } from '../university/campusSchedule';
import { useNowMinutes } from '../university/useNowMinutes';
import { TermSummary } from '../university/TermSummary';
import { TodaySheet } from './TodaySheet';
import { visibleRange } from './stageSchedule';
import { repeatLabel } from './StageDates';
import { StageEditor } from './StageEditor';
import { StageItemView } from './StageVisuals';
import { useDayTools } from './useDayTools';

type StageSheetState = { mode: 'new' } | { mode: 'edit'; stage: Stage } | null;

export function DayTools({ today, dayTools: providedTools, onOpenUniversity }: {
  today: string;
  dayTools?: ReturnType<typeof useDayTools>;
  onOpenUniversity?: () => void;
}) {
  const reduced = useReducedMotion();
  const [stageSheet, setStageSheet] = useState<StageSheetState>(null);
  const fallbackTools = useDayTools(!providedTools);
  const { data, busy, error, retry, saveStage, removeStage } = providedTools ?? fallbackTools;
  const nowMin = useNowMinutes();
  const { stages = [], campus, term } = data ?? {};
  const agenda = stages.map(stage => ({ stage, end: visibleRange(stage, today).end }))
    .sort((a, b) => Number(a.end < today) - Number(b.end < today)
      || (a.stage.order ?? 999) - (b.stage.order ?? 999) || a.end.localeCompare(b.end));
  const live = getLiveSchedule(campus?.classes ?? [], today, nowMin, term);
  const close = () => { if (!busy) setStageSheet(null); };
  const slot = live.current?.slot ?? live.nextToday?.slot ?? live.nextUpcoming?.slot;
  const when = live.current ? 'Ahora' : live.nextToday ? formatDurationUntil(live.nextToday.startsInMinutes)
    : live.nextUpcoming?.dayOffset === 7 ? 'En una semana' : live.nextUpcoming?.dayLabel;
  const following = live.current ? live.nextToday?.slot : live.todayClasses.find(c => slot && c.start > slot.start && !live.nextUpcoming);
  const showUniversity = Boolean(
    onOpenUniversity &&
    ((term && today >= term.start && today <= term.end) || (!term && (campus?.classes.length ?? 0) > 0)),
  );

  return (
    <aside className="day-agenda min-w-0" aria-label="Agenda">
      {showUniversity && onOpenUniversity && (
        <Button
          onClick={onOpenUniversity}
          title="Abrir horario"
          className="block w-full cursor-pointer rounded-lg text-left"
        >
          <span className="flex min-h-11 items-center gap-2 text-base font-semibold tracking-tight">
            <GraduationCap size={18} className="text-[var(--accent)]" />Universidad
            <ChevronRight size={15} className="ml-auto text-[var(--ink-soft)]" />
          </span>
          {slot && (
            <span className="mt-1 grid grid-cols-[auto_1fr] items-start gap-4">
              <span className="grid gap-1 text-sm font-medium tabular-nums">
                {slot.start}
                <span className="text-xs text-[var(--ink-soft)]">{slot.end}</span>
              </span>
              <span className="grid min-w-0 gap-1 border-l-2 border-[var(--accent)] pl-3">
                <span className="text-xs font-medium text-[var(--accent)]">
                  {when}{live.current && ', ' + formatRemaining(live.current.remainingMinutes).toLowerCase()}
                </span>
                <span className="text-[15px] font-semibold wrap-anywhere">{slot.title}</span>
                {slot.room && (
                  <span className="flex items-center gap-1 text-sm wrap-anywhere text-[var(--ink-soft)]">
                    <MapPin size={13} className="shrink-0" />{slot.room}
                  </span>
                )}
              </span>
            </span>
          )}
          {following && (
            <span className="mt-3 flex items-baseline gap-4 text-xs text-[var(--ink-soft)]">
              <span className="tabular-nums">{following.start}</span>
              <span className="truncate">{following.title}{following.room && ' / ' + following.room}</span>
            </span>
          )}
          {term && <span className="mt-4 block"><TermSummary term={term} today={today} /></span>}
        </Button>
      )}

      <section aria-label="Tiempos" className={showUniversity ? 'mt-4 border-t border-[var(--line)] pt-3' : ''}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Tiempos</h2>
          <IconButton
            variant="compact"
            disabled={!data}
            aria-label="Añadir cuenta regresiva o etapa"
            title="Añadir tiempo"
            onClick={() => setStageSheet({ mode: 'new' })}
          >
            <Plus size={16} />
          </IconButton>
        </div>

        {stages.length > 0 ? (
          <div className="divide-y divide-[var(--line)]">
            {agenda.map(({ stage: item }, index) => (
              <motion.button
                key={item.id}
                type="button"
                disabled={!data}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: reduced ? 0 : staggerDelay(index, 0.04, 0.16),
                  ease: vaultEase,
                }}
                onClick={() => setStageSheet({ mode: 'edit', stage: item })}
                className="calm-row-hover -mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-xl px-2 py-3.5 text-left"
              >
                <StageItemView stage={item} today={today} />
                {item.repeat && <span className="mt-1 block text-xs text-[var(--ink-soft)]">{repeatLabel(item.repeat)}</span>}
              </motion.button>
            ))}
          </div>
        ) : (
          <Button
            variant="quiet"
            disabled={!data}
            className="-ml-3 mt-1 inline-flex items-center gap-2 text-sm text-[var(--ink-soft)]"
            onClick={() => setStageSheet({ mode: 'new' })}
          >
            <CalendarRange size={15} />
            Añadir cuenta regresiva o etapa
          </Button>
        )}
      </section>

      {!stageSheet && error && <Button variant="quiet" onClick={retry}>{error} Reintentar</Button>}

      {stageSheet && (
        <TodaySheet
          title={stageSheet.mode === 'new' ? 'Nuevo tiempo' : 'Editar tiempo'}
          close={close}
        >
          <StageEditor
            today={today}
            stage={stageSheet.mode === 'edit' ? stageSheet.stage : undefined}
            busy={busy}
            save={async (value) => {
              if (await saveStage(value)) setStageSheet(null);
            }}
            remove={
              stageSheet.mode === 'edit'
                ? async () => {
                    if (await removeStage(stageSheet.stage.id)) setStageSheet(null);
                  }
                : undefined
            }
          />
          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
        </TodaySheet>
      )}
    </aside>
  );
}
