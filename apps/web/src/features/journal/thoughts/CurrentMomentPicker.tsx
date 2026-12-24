import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronRight, X } from 'lucide-react';
import {
  findClosestEmotionByCoords,
  findEmotionGuide,
  inferEmotionsFromText,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type Thought,
} from '@laifos/core';
import { Button, IconButton, Input } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { timing } from '../../../lib/motion';
import { EmotionFieldExplorer } from '../emotions/EmotionFieldExplorer';
import { getThoughtExcerpt, getThoughtHeadline } from './thoughtContent';
import {
  buildThoughtRescuePreview,
  requestThoughtRescue,
  type ThoughtRescueRecommendation,
  type ThoughtRunChat,
} from './thoughtAi';

const MAX_SELECTED = 5;

function averageCoords(guides: readonly EmotionGuideEntry[]) {
  if (guides.length === 0) return undefined;
  let vx = 0;
  let vy = 0;
  for (const g of guides) {
    vx += g.coords.x;
    vy += g.coords.y;
  }
  return { valence: vx / guides.length, energy: vy / guides.length };
}

export function CurrentMomentPicker({
  open,
  initialEmotions = [],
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<ThoughtRescueRecommendation[]>([]);

  useEffect(() => {
    if (!open) return;
    setView(initialAiOpen ? 'ai' : 'grid');
    setSelectedGuides(initialEmotions);
    setActiveGuide(initialEmotions[0] ?? findClosestEmotionByCoords(0, 0));
    setQuickText(initialQuery);
    setDetectHint('');
    setAiResults([]);
    setError(null);
    setPreviewOpen(false);
  }, [open, initialEmotions, initialQuery, initialAiOpen]);

  const toggleGuide = (label: string) => {
    const entry = findEmotionGuide(label);
    if (!entry) return;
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
      setDetectHint('No detecté una emoción clara; puedes elegir en la cuadrícula.');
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

  const effectiveGuides = selectedGuides.length > 0 ? selectedGuides : [activeGuide];
  const liveMatch = useMemo(() => {
    if (thoughts.length === 0) return null;
    return (
      matchWritingsForMoment(
        {
          emotions: effectiveGuides.map((g) => g.label),
          coords: averageCoords(effectiveGuides),
          queryText: quickText.trim() || undefined,
          limit: 1,
        },
        thoughts,
      )[0] ?? null
    );
  }, [effectiveGuides, quickText, thoughts]);

  const rescueQuery = quickText.trim() || effectiveGuides.map((g) => g.label).join(', ');
  const { preview } = useMemo(() => buildThoughtRescuePreview(thoughts, rescueQuery), [thoughts, rescueQuery]);

  const handleAskAi = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!runChat) return;
    setLoading(true);
    setError(null);
    try {
      const recommendations = await requestThoughtRescue({
        thoughts,
        queryText: rescueQuery,
        runChat,
      });
      setAiResults(recommendations);
      if (recommendations.length === 0) setError('No encontré una recomendación clara esta vez.');
    } catch {
      setError('No se pudo conectar con la IA ahora mismo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label={view === 'ai' ? 'Pedirle a la IA' : '¿Cómo estás ahora?'} size="lg">
      <div className="space-y-4">
        <div data-sheet-grip className="mx-auto -mt-1 mb-1 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

        <div data-sheet-grip className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {view === 'ai' ? 'Pedirle a la IA' : '¿Cómo estás ahora?'}
          </h2>
          <IconButton type="button" variant="close" onClick={onClose} aria-label="Cerrar">
            <X className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {view === 'ai' ? (
            <motion.div
              key="moment-ai"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
              className="space-y-4"
            >
              {hasConfiguredModel && runChat ? (
                <>
                  <form onSubmit={(e) => void handleAskAi(e)} className="space-y-3">
                    <textarea
                      value={quickText}
                      onChange={(event) => setQuickText(event.target.value)}
                      placeholder="Cuéntame qué pasa, cómo te sientes o qué idea buscas..."
                      rows={3}
                      autoFocus
                      className="w-full resize-none rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-expanded={previewOpen}
                        onClick={() => setPreviewOpen((prev) => !prev)}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
                      >
                        <ChevronRight
                          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${previewOpen ? 'rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                        <span>Ver qué se enviará</span>
                      </button>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={loading || thoughts.length === 0}
                        className="inline-flex shrink-0 items-center whitespace-nowrap"
                      >
                        {loading ? 'Buscando…' : 'Buscar con IA'}
                      </Button>
                    </div>
                  </form>

                  {previewOpen && (
                    <div className="space-y-1 border-l border-[var(--line)] pl-3">
                      <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-xs text-[var(--ink-soft)]">
                        {preview}
                      </p>
                      <p className="text-[11px] text-[var(--ink-faint)]">
                        {demo ? 'Simulación local. No se envía nada.' : 'Se enviará a tu proveedor configurado.'}
                      </p>
                    </div>
                  )}

                  {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}

                  {aiResults.length > 0 && (
                    <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                      {aiResults.map(({ thought, reason }) => (
                        <button
                          key={thought.id}
                          type="button"
                          onClick={() => {
                            onReadThought(thought, selectedGuides, quickText.trim() || undefined);
                            onClose();
                          }}
                          className="flex w-full cursor-pointer flex-col gap-0.5 py-3 text-left transition-opacity hover:opacity-85"
                        >
                          <span className="text-[15px] font-medium text-[var(--ink)]">{getThoughtHeadline(thought)}</span>
                          <span className="text-xs text-[var(--ink-soft)]">{reason}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <p className="text-sm text-[var(--ink-soft)]">
                    Configura un proveedor de IA en Ajustes para buscar entre tus escritos.
                  </p>
                  {onOpenSettings && (
                    <Button type="button" variant="primary" onClick={() => { onClose(); onOpenSettings(); }}>
                      Ir a Ajustes
                    </Button>
                  )}
                </div>
              )}

              <div className="border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  onClick={() => setView('grid')}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  O elegir en la cuadrícula de emociones
                </button>
              </div>
            </motion.div>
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
                    placeholder="Escribe rápido cómo te sientes..."
                    className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                  />
                  <Button
                    type="submit"
                    variant="quiet"
                    disabled={!quickText.trim()}
                    className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] disabled:opacity-45"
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 py-1 text-xs font-medium text-[var(--ink)] transition-opacity hover:opacity-85"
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

              {liveMatch && (
                <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs text-[var(--ink-faint)]">Te puede servir leer</p>
                      <p className="text-[15px] font-medium text-[var(--ink)]">
                        {getThoughtHeadline(liveMatch.thought)}
                      </p>
                      <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {getThoughtExcerpt(liveMatch.thought) || liveMatch.thought.readWhen}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => {
                          onReadThought(liveMatch.thought, effectiveGuides, quickText.trim() || undefined);
                          onClose();
                        }}
                        className="inline-flex items-center whitespace-nowrap"
                      >
                        Leer este escrito
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={() => {
                          onApplyMoment(effectiveGuides, quickText.trim() || undefined);
                          onClose();
                        }}
                        className="inline-flex items-center whitespace-nowrap"
                      >
                        Usar este momento
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <div className="border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  onClick={() => setView('ai')}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  O buscar con IA
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
