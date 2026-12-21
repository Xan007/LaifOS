import { useMemo, useState } from 'react';
import { emotionCoincidences, type EmotionAnalyticsReport } from '@laifos/core';
import { motion } from 'motion/react';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { EmotionVisual } from '../emotions/EmotionVisual';
import { formatEntryDateShort } from '../format';

function frequency(days: number, total: number) {
  if (days < total) return 'en ' + days + ' de esos días';
  return total === 2 ? 'ambos días' : 'todos esos días';
}

export function EmotionCoincidences({ report, onOpenEntry }: {
  report: EmotionAnalyticsReport;
  onOpenEntry: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pairs = useMemo(() => emotionCoincidences(report.dayTapestry), [report]);
  const current = index < pairs.length ? index : 0;
  const pair = pairs[current];
  function move(delta: number) {
    setExpanded(false);
    setIndex((current + delta + pairs.length) % pairs.length);
  }
  if (!pair) {
    return (
      <p className="border-t border-[var(--line)] pt-5 text-[13px] text-[var(--ink-soft)]">
        {report.totalCheckIns
          ? 'Cuando una emoción y una situación coincidan en dos días distintos, lo verás aquí.'
          : 'No hay emociones guardadas en este periodo.'}
      </p>
    );
  }

  return (
    <section aria-label="Coincidencias" className="space-y-3 border-t border-[var(--line)] pt-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Lo que se repite</h2>
        {pairs.length > 1 && (
          <div className="flex items-center gap-1 text-xs text-[var(--ink-soft)]">
            <IconButton variant="close" aria-label="Coincidencia anterior" onClick={() => move(-1)}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <span>{current + 1} de {pairs.length}</span>
            <IconButton variant="close" aria-label="Siguiente coincidencia" onClick={() => move(1)}>
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
        )}
      </div>
      <motion.div key={current} initial={{ opacity: 0.5, y: 4 }} animate={{ opacity: 1, y: 0 }}
        transition={timing.quick} className="flex items-start gap-3 sm:gap-5" aria-live="polite">
        <EmotionVisual emotion={pair.emotion} size={92} className="max-sm:size-16" />
        <div className="min-w-0 max-w-[55ch] space-y-1 [overflow-wrap:anywhere]">
          <p className="text-base font-medium leading-snug text-[var(--ink)] sm:text-lg">
            {pair.emotion} y «{pair.trigger}» coincidieron en {pair.days} días.
          </p>
          {pair.signal && <p className="text-[13px] text-[var(--ink-soft)]">
            Notaste «{pair.signal.label}» {frequency(pair.signal.days, pair.days)}.
          </p>}
          {pair.help && <p className="text-[13px] text-[var(--ink-soft)]">
            Marcaste «{pair.help.label}» como ayuda {frequency(pair.help.days, pair.days)}.
          </p>}
          <Button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg text-[13px] font-medium text-[var(--accent)]">
            {expanded ? 'Ocultar entradas' : 'Ver entradas'}
            <ChevronDown className={`size-4 motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </Button>
          {expanded && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={timing.quick}>
              <p className="mb-2 text-xs text-[var(--ink-soft)]">
                En total, registraste «{pair.emotion}» con alguna situación en {pair.observedDays} días.
                {' '}¿Qué cambió de un día a otro?
              </p>
              <div className="max-h-48 divide-y divide-[var(--line)] overflow-y-auto">
                {pair.sources.map((source) => (
                  <Button key={source.id} onClick={() => onOpenEntry(source.id)}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-1 text-left text-xs hover:bg-[var(--bg-inset)]">
                    <span className="shrink-0 text-[var(--ink-soft)]">{formatEntryDateShort(source.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{source.title}</span>
                      {source.helpedBy.length > 0 && (
                        <span className="block text-[var(--ink-soft)]">Te ayudó {source.helpedBy.join(', ')}</span>
                      )}
                    </span>
                    <ArrowUpRight className="size-4 text-[var(--accent)]" />
                  </Button>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </section>
  );
}
