import { EmotionBatch } from './EmotionBatch';
import { journalEpisodes, filterMoments, focusEntries } from './episodes';
import { EmotionMoments } from './EmotionMoments';
import { demoAnalysis } from '../mocks/demoAnalysis';
import { reviewEntries, type Candidate, type BatchActions } from './batchAnalysis';
import { EmotionCoincidences } from './EmotionCoincidences';
import { useMemo, useState } from 'react';
import {
  buildEmotionAnalytics,
  type AiChatRequest,
  type AiChatResponse,
  type EmotionRange,
} from '@laifos/core';
import { Button } from '../../../components/ui/Controls';
import type { JournalEntry } from '../types';
import { EmotionDictionarySection } from './EmotionDictionarySection';
import { PatternsAiModal, SessionSummaryModal } from './EmotionMapModals';
import { EmotionTapestrySection } from './EmotionTapestrySection';
import { EmotionTriggerImpactSection } from './EmotionTriggerImpactSection';

const RANGES: readonly { id: EmotionRange; label: string; long: string }[] = [
  { id: '14d', label: '14 días', long: 'últimos 14 días' },
  { id: '30d', label: '30 días', long: 'últimos 30 días' },
  { id: '90d', label: '3 meses', long: 'últimos 3 meses' },
  { id: 'all', label: 'Todo', long: 'todo el historial' },
];

export interface EmotionMapViewProps extends BatchActions {
  entries: readonly JournalEntry[];
  emotions: readonly { id: string; label: string }[];
  onOpenEntry: (entryId: string) => void;
  onAddHelpedBy?: (entryId: string, emotionLabel: string, item: string) => void;
  assistantName?: string;
  assistantTone?: string;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  hasConfiguredModel?: boolean;
}

export function EmotionMapView({
  entries,
  emotions,
  updateEntry,
  createEmotion,
  onOpenEntry,
  onAddHelpedBy,
  runChat,
  hasConfiguredModel,
}: EmotionMapViewProps) {
  const [range, setRange] = useState<EmotionRange>('30d');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<Candidate[] | null>(null);
  const candidates = useMemo(() => reviewEntries(entries, range, emotions), [entries, range, emotions]);
  const [selected, setSelected] = useState<string[]>([]);
  const [together, setTogether] = useState(false);
  const labelById = useMemo(() => new Map(emotions.map((item) => [item.id, item.label])), [emotions]);

  const analyticsEntries = useMemo(
    () =>
      entries.map((entry) => ({
        id: entry.id,
        title: entry.title,
        emotions: entry.emotions.map((id) => labelById.get(id) ?? id.replace(/^custom:/, '')),
        emotionCheckIns: entry.emotionCheckIns,
        createdAt: entry.createdAt ?? new Date(`${entry.date}T12:00:00`).toISOString(),
        deletedAt: null,
      })),
    [entries, labelById],
  );

  const report = useMemo(() => buildEmotionAnalytics(analyticsEntries, range), [analyticsEntries, range]);
  const moments = useMemo(() => filterMoments(report, selected, together), [report, selected, together]);
  const focused = useMemo(() => focusEntries(candidates, moments, selected), [candidates, moments, selected]);
  const scope = analysis === 'all' ? focused : focused.filter((row) => row.id === analysis);
  const episodes = useMemo(() => journalEpisodes(focused), [focused]);
  const activeRange = RANGES.find((item) => item.id === range) ?? RANGES[1];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-12">
      {/* Range control + discreet actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label="Rango de tiempo"
          className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[var(--bg-inset)] p-1"
        >
          {RANGES.map((item) => {
            const active = range === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => { setRange(item.id); setSelected([]); setTogether(false); }}
                className={`min-h-11 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors sm:min-h-8 ${
                  active
                    ? 'bg-[var(--bg-canvas)] text-[var(--ink)]'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="quiet"
            onClick={() => setSummaryOpen(true)}
            className="min-h-9 px-3 py-1.5 text-xs"
          >
            Resumen para sesión
          </Button>
          <Button
            type="button"
            variant="quiet"
            onClick={() => setAnalysis('all')}
            className="min-h-9 px-3 py-1.5 text-xs text-[var(--accent)]"
          >
            Ver patrones con IA
          </Button>
        </div>
      </div>

      <EmotionBatch key={'batch-' + range} candidates={focused} snapshot={snapshot} setSnapshot={setSnapshot} emotions={emotions}
        chat={hasConfiguredModel ? runChat : undefined} demo={runChat === demoAnalysis}
        updateEntry={updateEntry} createEmotion={createEmotion} />
      <EmotionMoments key={'moments-' + range} profiles={report.emotionProfiles} moments={moments} episodes={episodes}
        selected={selected} select={setSelected} together={together} setTogether={setTogether}
        openEntry={onOpenEntry} analyze={(id) => setAnalysis(id ?? 'all')} candidates={focused} />
      {!!selected.length && <h2 className="text-base font-semibold">Todo el periodo</h2>}
      <EmotionCoincidences key={range} report={report} onOpenEntry={onOpenEntry} />
      <EmotionTapestrySection days={report.dayTapestry} onOpenEntry={onOpenEntry} />
      <EmotionTriggerImpactSection
        items={report.triggerImpact}
        onOpenEntry={onOpenEntry}
      />
      <EmotionDictionarySection
        profiles={report.emotionProfiles}
        onOpenEntry={onOpenEntry}
        onAddHelpedBy={onAddHelpedBy}
      />

      <SessionSummaryModal
        open={summaryOpen}
        report={report}
        rangeLabel={activeRange.long}
        onClose={() => setSummaryOpen(false)}
      />
      {analysis && <PatternsAiModal key={JSON.stringify(candidates.map(({ id, updatedAt }) => [id, updatedAt]))}
        entries={scope}
        openEntry={onOpenEntry}
        review={scope.length ? (items) => { setAnalysis(null); setSnapshot(items); } : undefined}
        runChat={runChat}
        hasConfiguredModel={hasConfiguredModel}
        onClose={() => setAnalysis(null)}
      />}
    </div>
  );
}
