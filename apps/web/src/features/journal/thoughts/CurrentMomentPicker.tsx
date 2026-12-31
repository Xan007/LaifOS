import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import {
  findClosestEmotionByCoords,
  findEmotionGuide,
  inferEmotionsFromText,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type Thought,
} from '@laifos/core';
import { Button, Input } from '../../../components/ui/Controls';
import { Sheet } from '../../../components/ui/Sheet';
import { timing } from '../../../lib/motion';
import { EmotionFieldExplorer } from '../emotions/EmotionFieldExplorer';
import { MomentLiveMatchCard } from './MomentLiveMatchCard';
import {
  buildThoughtRescuePreview,
  requestThoughtRescue,
  type ThoughtRescueRecommendation,
  type ThoughtRunChat,
} from './thoughtAi';
import { MomentAiPanel } from './MomentAiPanel';

const MAX_SELECTED = 5;
const EMPTY_GUIDES: EmotionGuideEntry[] = [];

export function CurrentMomentPicker({
  open,
  initialEmotions = EMPTY_GUIDES,
  initialQuery = '',
  initialAiOpen = false,
  thoughts,
  runChat,
  hasConfiguredModel = false,
  demo = false,
  onApplyMoment,
  onReadThought,
  onClose,
  onOpenSettings,
}: {
  open: boolean;
  initialEmotions?: EmotionGuideEntry[];
  initialQuery?: string;
  initialAiOpen?: boolean;
  thoughts: readonly Thought[];
  runChat?: ThoughtRunChat;
  hasConfiguredModel?: boolean;
  demo?: boolean;
  onApplyMoment: (guides: EmotionGuideEntry[], queryText?: string) => void;
  onReadThought: (thought: Thought, guides: EmotionGuideEntry[], queryText?: string) => void;
  onClose: () => void;
  onOpenSettings?: () => void;
}) {
  const reduced = useReducedMotion();
  const [view, setView] = useState<'grid' | 'ai'>(initialAiOpen ? 'ai' : 'grid');
  const [selectedGuides, setSelectedGuides] = useState<EmotionGuideEntry[]>(initialEmotions);
  const [activeGuide, setActiveGuide] = useState<EmotionGuideEntry>(
    () => initialEmotions[0] ?? findClosestEmotionByCoords(0, 0),
  );
  const [quickText, setQuickText] = useState(initialQuery);
  const [detectHint, setDetectHint] = useState('');
  const [previewOpen, setPreviewOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiSearched, setAiSearched] = useState(false);
  const [aiResults, setAiResults] = useState<ThoughtRescueRecommendation[]>([]);

  useEffect(() => {
    if (!open) return;
    setView(initialAiOpen ? 'ai' : 'grid');
    setSelectedGuides(initialEmotions);
    setActiveGuide(initialEmotions[0] ?? findClosestEmotionByCoords(0, 0));
    setQuickText(initialQuery);
    setDetectHint('');
    setAiResults([]);
    setAiSearched(false);
    setError(null);
    setPreviewOpen(true);
  }, [open, initialEmotions, initialQuery, initialAiOpen]);

  const toggleGuide = (label: string) => {
    const entry = findEmotionGuide(label);
    if (!entry) return;
    setAiResults([]);
    setAiSearched(false);
    setSelectedGuides((prev) => {
      const exists = prev.some((item) => item.id === entry.id);
      if (exists) return prev.filter((item) => item.id !== entry.id);
      if (prev.length >= MAX_SELECTED) return prev;
      return [...prev, entry];
    });
  };

  const handleDetect = (event?: React.FormEvent) => {
    event?.preventDefault();
    const clean = quickText.trim();
    if (!clean) return;
    const detected = inferEmotionsFromText(clean, 3);
    if (detected.length === 0) {
      setDetectHint('Busqué por tema y situación. También puedes sumar una emoción abajo.');
      return;
    }
    setSelectedGuides((prev) => {
      const next = [...prev];
      for (const item of detected) {
        if (next.length >= MAX_SELECTED) break;
        if (!next.some((existing) => existing.id === item.id)) next.push(item);
      }
      return next;
    });
    setActiveGuide(detected[0]!);
    setDetectHint(`Añadidas: ${detected.map((item) => item.label).join(', ')}`);
  };

  const emotionLabels = useMemo(() => selectedGuides.map((g) => g.label), [selectedGuides]);

  const liveMatch = useMemo(() => {
    if (!open || view !== 'grid' || thoughts.length === 0) return null;
    return (
      matchWritingsForMoment(
        {
          emotions: emotionLabels,
          queryText: quickText.trim() || undefined,
          limit: 1,
        },
        thoughts,
      )[0] ?? null
    );
  }, [open, view, emotionLabels, quickText, thoughts]);

  const hasMomentInput = Boolean(quickText.trim() || emotionLabels.length > 0);
  const { preview, candidateIds } = useMemo(
    () =>
      open && view === 'ai' && hasMomentInput
        ? buildThoughtRescuePreview(thoughts, quickText, emotionLabels)
        : { preview: 'Describe qué pasa o elige una emoción para ver exactamente qué se enviará.', candidateIds: [] },
    [open, view, thoughts, quickText, emotionLabels, hasMomentInput],
  );

  const handleAskAi = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!runChat || !previewOpen || !candidateIds.length || loading) return;
    setLoading(true);
    setError(null);
    setAiSearched(false);
    try {
      const recommendations = await requestThoughtRescue({
        thoughts,
        queryText: quickText,
        emotions: emotionLabels,
        runChat,
      });
      setAiResults(recommendations);
      setAiSearched(true);
    } catch {
      setError('No se pudo conectar con la IA ahora mismo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label={view === 'ai' ? 'Buscar con IA' : '¿Cómo estás ahora?'} size="lg">
      <div className="space-y-4">
        <AnimatePresence mode="wait" initial={false}>
          {view === 'ai' ? (
            <MomentAiPanel
              reduced={reduced}
              hasConfiguredModel={hasConfiguredModel}
              runChat={runChat}
              quickText={quickText}
              setQuickText={(value) => {
                setQuickText(value);
                setAiResults([]);
                setAiSearched(false);
                setError(null);
              }}
              previewOpen={previewOpen}
              setPreviewOpen={setPreviewOpen}
              preview={preview}
              demo={demo}
              loading={loading}
              error={error}
              aiSearched={aiSearched}
              thoughtsCount={candidateIds.length}
              aiResults={aiResults}
              selectedGuides={selectedGuides}
              onRemoveGuide={toggleGuide}
              onAskAi={(e) => void handleAskAi(e)}
              onReadThought={onReadThought}
              onOpenSettings={onOpenSettings}
              onSwitchToGrid={() => setView('grid')}
              onClose={onClose}
            />
          ) : (
            <motion.div
              key="moment-grid"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
              className="space-y-4"
            >
              <form onSubmit={handleDetect} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Input
                    value={quickText}
                    onChange={(event) => {
                      setQuickText(event.target.value);
                      if (detectHint) setDetectHint('');
                    }}
                    placeholder="¿Qué pasó?"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                  />
                  <Button
                    type="submit"
                    variant="quiet"
                    disabled={!quickText.trim()}
                    className="inline-flex shrink-0 items-center whitespace-nowrap px-2 py-2 text-xs font-medium text-[var(--ink)] disabled:opacity-45"
                  >
                    Detectar
                  </Button>
                </div>
                {detectHint && <p className="text-xs text-[var(--ink-faint)]">{detectHint}</p>}
              </form>

              <EmotionFieldExplorer
                initialLabel={activeGuide.label}
                selected={(label) => selectedGuides.some((item) => item.label === label)}
                onSelect={toggleGuide}
                onActiveChange={setActiveGuide}
                selectedActionLabel="Quitar"
                full={selectedGuides.length >= MAX_SELECTED}
              />

              {selectedGuides.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedGuides.map((guide) => (
                    <button
                      key={guide.id}
                      type="button"
                      onClick={() => toggleGuide(guide.label)}
                      className="inline-flex cursor-pointer items-center gap-1.5 min-h-10 text-xs font-medium text-[var(--ink)] transition-opacity hover:opacity-85"
                    >
                      <span>{guide.label}</span>
                      <X className="h-3 w-3 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                    </button>
                  ))}
                  {selectedGuides.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setSelectedGuides([])}
                      className="cursor-pointer px-2 py-1 text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              )}

              {!liveMatch && hasMomentInput && (
                <p role="status" className="text-sm text-[var(--ink-soft)]">Sin coincidencias.</p>
              )}

              {liveMatch && (
                <MomentLiveMatchCard
                  thought={liveMatch.thought}
                  reason={liveMatch.reason}
                  effectiveGuides={selectedGuides}
                  quickText={quickText}
                  onReadThought={onReadThought}
                  onApplyMoment={onApplyMoment}
                  onClose={onClose}
                />
              )}

              <div className="border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  onClick={() => setView('ai')}
                  className="cursor-pointer text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
                >
                  Buscar con IA
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Sheet>
  );
}
