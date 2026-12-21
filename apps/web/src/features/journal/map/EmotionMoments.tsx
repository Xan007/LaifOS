import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { motion } from 'motion/react';
import type { EmotionAnalyticsReport } from '@laifos/core';
import { Button, Chip } from '../../../components/ui/Controls';
import { EmotionVisual } from '../emotions/EmotionVisual';
import { formatEntryDateShort } from '../format';
import { momentStats, type Episode, type Moment } from './episodes';
import type { Candidate } from './batchAnalysis';
import { EvidenceLines } from './EmotionEvidence';

interface Props {
  profiles: EmotionAnalyticsReport['emotionProfiles'];
  moments: Moment[];
  episodes: Episode[];
  selected: string[];
  select: (value: string[]) => void;
  together: boolean;
  setTogether: (value: boolean) => void;
  openEntry: (id: string) => void;
  analyze: (id?: string) => void;
  candidates: Candidate[];
}

const chipStyle = 'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-xs text-[var(--ink)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]';

export function EmotionMoments({ profiles, moments, episodes, selected, select, together, setTogether, openEntry, analyze, candidates }: Props) {
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(6);
  const readable = useMemo(() => new Map(candidates.map((row) => [row.id, row.body])), [candidates]);
  const days = new Set(moments.map((row) => row.date)).size;
  const stats = useMemo(() => momentStats(moments, selected), [moments, selected]);
  const byId = useMemo(() => {
    const lookup = new Map<string, Episode[]>();
    for (const item of episodes) lookup.set(item.id, [...(lookup.get(item.id) ?? []), item]);
    return lookup;
  }, [episodes]);
  if (!profiles.length) return null;
  const difficult = profiles.filter((item) => item.valence === 'draining').map((item) => item.label);
  function choose(next: string[]) {
    setTogether(false);
    setLimit(6);
    select(next);
  }
  return <section aria-label="Mis momentos" className="space-y-4 border-t border-[var(--line)] pt-5 text-[var(--ink)]">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Mis momentos</h2>
      <span className="text-xs text-[var(--ink-soft)]">{moments.length} {moments.length === 1 ? 'entrada' : 'entradas'} en {days} {days === 1 ? 'día' : 'días'}</span>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Chip className={chipStyle} aria-pressed={!selected.length} onClick={() => choose([])}>Todas</Chip>
      {difficult.length > 1 && <Chip className={chipStyle} aria-pressed={difficult.every((v) => selected.includes(v)) && selected.length === difficult.length}
        onClick={() => { choose(difficult); setMore(true); }}>Días difíciles</Chip>}
      {profiles.filter((item, i) => more || i < 6 || selected.includes(item.label)).map(({ id, label, count }) => (
        <Chip key={id} className={chipStyle} aria-pressed={selected.includes(label)}
          onClick={() => choose(selected.includes(label) ? selected.filter((v) => v !== label) : [...selected, label])}>
          <EmotionVisual emotion={label} size={28} /> {label} <span className="opacity-70">{count}</span>
        </Chip>
      ))}
      {profiles.length > 6 && <Button variant="quiet" onClick={() => setMore(!more)}>{more ? 'Ver menos' : 'Más emociones'}</Button>}
    </div>
    {selected.length > 1 && <div className="flex flex-wrap gap-2">
      <Chip className={chipStyle} aria-pressed={!together} onClick={() => setTogether(false)}>Cualquiera</Chip>
      <Chip className={chipStyle} aria-pressed={together} onClick={() => setTogether(true)}>Juntas en la misma entrada</Chip>
    </div>}
    {selected.length > 0 && candidates.length > 0 && <Button onClick={() => analyze()} variant="primary">
      Analizar esta selección con IA
    </Button>}
    {stats.length > 0 && <dl className="space-y-2 text-[13px]">
      {stats.map(({ title, items }) => <div key={title} className="flex flex-wrap gap-x-4 gap-y-1">
        <dt className="w-36 text-[var(--ink-soft)]">{title}</dt>
        <dd className="min-w-0 flex-auto basis-48 [overflow-wrap:anywhere]">{items.slice(0, 4).map(({ label, days }) =>
          label + ' (' + days + (days === 1 ? ' día)' : ' días)')).join(', ')}</dd>
      </div>)}
    </dl>}
    {!moments.length ? <p className="text-sm">Estas emociones no aparecen juntas en el periodo elegido.</p> : <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Entrada por entrada</h3>
        <Button variant="quiet" onClick={() => setExpanded(!expanded)}>{expanded ? 'Recoger detalles' : 'Desplegar detalles'}</Button>
      </div>
      <motion.div key={JSON.stringify([selected, together, expanded])} initial={{ opacity: 0.6 }} animate={{ opacity: 1 }}
        className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {moments.slice(0, limit).map((row, index) => {
          const related = byId.get(row.id) ?? [];
          const example = related[0]?.evidence;
          const excerpt = example?.triggerTags ?? example?.thought ?? example?.action ?? example?.impact ?? example?.signals;
          return <details key={row.id} open={expanded || index === 0} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3">
              <span className="w-14 shrink-0 text-xs text-[var(--ink-soft)]">{formatEntryDateShort(row.date)}<br />{row.date.slice(0, 4)}</span>
              <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                <span className="block font-medium">{row.title}</span>
                <span className="block text-xs text-[var(--ink-soft)]">{row.labels.join(', ')}</span>
                {excerpt && <span className="mt-1 block truncate text-xs group-open:hidden">«{excerpt}»</span>}
              </span>
              <ChevronDown className="size-4 shrink-0 text-[var(--accent)] motion-safe:transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-4 pb-3 sm:pl-[68px]">
              {row.matches.map((chip, i) => {
                const episode = related.find((item) => item.label === chip.label);
                return <div key={i} className="flex items-start gap-3 text-sm [overflow-wrap:anywhere]">
                  <EmotionVisual emotion={chip.label} size={46} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <h4 className="font-medium">{chip.label}{episode?.inferred ? ' (IA)' : ''}</h4>
                    <EvidenceLines evidence={episode?.evidence ?? {}} tags={episode?.tags ?? {
                      triggerTags: chip.triggerTags.join(', '), signals: chip.signals.join(', '), helpedBy: chip.helpedBy.join(', '),
                    }} />
                    {chip.triggerNote && <p>Antes — {chip.triggerNote}</p>}
                    {chip.note && <p>Mi nota — {chip.note}</p>}
                    {chip.helpedNote && <p>Me ayudó — {chip.helpedNote}</p>}
                  </div>
                </div>;
              })}
              {!related.length && readable.has(row.id) && (
                <p className="line-clamp-3 text-[13px] text-[var(--ink-soft)] [overflow-wrap:anywhere]">{readable.get(row.id)?.slice(0, 350)}</p>
              )}
              <div className="flex flex-wrap items-center gap-1">
              {readable.has(row.id) && <Button variant="quiet" className="text-[var(--accent)]" onClick={() => analyze(row.id)}>
                Analizar este momento
              </Button>}
              <Button variant="quiet" onClick={() => openEntry(row.id)} className="inline-flex items-center gap-1">
                Abrir entrada <ArrowUpRight className="size-4" />
              </Button>
              </div>
            </div>
          </details>;
        })}
      </motion.div>
      {limit < moments.length && <Button variant="quiet" onClick={() => setLimit(limit + 12)}>Ver más entradas ({moments.length - limit})</Button>}
    </>}
  </section>;
}
