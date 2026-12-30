import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search, Square, Volume2 } from 'lucide-react';
import type { FishModel } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { searchFishVoices, type FishSortBy, type FishVoiceResult } from '../../lib/voice-engine/providers';
import { createVoiceRuntime, type VoiceRuntime } from '../../lib/voice-engine/voice-runtime';

function releaseSample(sample: HTMLAudioElement | null) {
  if (!sample) return;
  sample.pause();
  sample.removeAttribute('src');
  sample.load();
}
const compactCount = new Intl.NumberFormat('es', { notation: 'compact' });

const SORT_OPTIONS: ReadonlyArray<{ id: FishSortBy; label: string }> = [
  { id: 'score', label: 'Relevancia' },
  { id: 'task_count', label: 'Más usadas' },
  { id: 'created_at', label: 'Recientes' },
];

export function FishVoicePicker({
  apiKey,
  model,
  workerBase,
  selectedVoiceId,
  onSelect,
}: {
  apiKey: string;
  model: FishModel;
  workerBase: string;
  selectedVoiceId?: string;
  onSelect: (voice: { id: string; title: string }) => void;
}) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState<'es' | ''>('es');
  const [sortBy, setSortBy] = useState<FishSortBy>('score');
  const [submitted, setSubmitted] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewState, setPreviewState] = useState<{ id: string; status: 'loading' | 'playing' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<FishVoiceResult[] | null>(null);
  const activeRuntimeRef = useRef<VoiceRuntime | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const sampleTimeout = useRef<number | undefined>(undefined);
  const sampleRef = useRef<HTMLAudioElement | null>(null);
  const stopPreview = useCallback(() => {
    window.clearTimeout(sampleTimeout.current);
    releaseSample(sampleRef.current);
    sampleRef.current = null;
    activeRuntimeRef.current?.dispose();
    activeRuntimeRef.current = null;
    setPreviewState(null);
  }, []);

  useLayoutEffect(() => () => {
    window.clearTimeout(sampleTimeout.current);
    releaseSample(sampleRef.current);
    sampleRef.current = null;
    searchAbortRef.current?.abort();
    activeRuntimeRef.current?.dispose();
    activeRuntimeRef.current = null;
  }, []);
  const runSearch = useCallback(async (nextPage: number, nextQuery: string, nextLang: 'es' | '', nextSort: FishSortBy) => {
    stopPreview();
    setItems(null);
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const res = await searchFishVoices({
        query: nextQuery, language: nextLang, sortBy: nextSort, page: nextPage,
        workerBase, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      if (controller.signal.aborted) return;
      setItems(res.items);
      setHasMore(nextPage < 20 && Boolean(res.hasMore));
      setSubmitted(nextQuery);
      setPage(nextPage);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las voces.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [workerBase, stopPreview]);

  useEffect(() => {
    void runSearch(1, query, language, sortBy);
  }, [language, sortBy, workerBase]);
  const handlePreview = async (voice: FishVoiceResult) => {
    if (previewState?.id === voice.id) { stopPreview(); return; }
    stopPreview();
    unlockWorkoutAudio();
    setError(null);
    setPreviewState({ id: voice.id, status: 'loading' });
    if (voice.sample && /^https:\/\/platform\.r2\.fish\.audio\/task\/[a-f0-9]{32}\.mp3$/.test(voice.sample)) {
      const audio = new Audio(voice.sample);
      audio.onerror = () => {
        if (sampleRef.current !== audio) return;
        stopPreview();
        setError('Esta muestra no está disponible. Elige la voz y prueba una frase con tu clave.');
      };
      sampleRef.current = audio;
      sampleTimeout.current = window.setTimeout(() => {
        if (sampleRef.current !== audio) return;
        stopPreview();
        setError('La muestra tardó en cargar. Toca Oír para volver a intentarlo.');
      }, 8000);
      audio.onended = () => { if (sampleRef.current === audio) stopPreview(); };
      audio.ontimeupdate = () => { if (sampleRef.current === audio && audio.currentTime >= 8) stopPreview(); };
      try {
        await audio.play();
        if (sampleRef.current === audio) {
          window.clearTimeout(sampleTimeout.current);
          setPreviewState({ id: voice.id, status: 'playing' });
        }
        return;
      } catch {
        if (sampleRef.current !== audio) return;
        stopPreview();
        setError('Muestra no disponible. Puedes elegir la voz y probarla con tu clave.');
        return;
      }
    }
    if (!apiKey.trim()) {
      stopPreview();
      setError('Esta voz no tiene muestra pública. Para generar una prueba necesitas la clave de Fish Audio.');
      return;
    }
    const runtime = createVoiceRuntime({
      voiceSettings: {
        provider: 'fish', fishApiKey: apiKey.trim(), fishModel: model,
        fishVoiceId: voice.id, fishVoiceName: voice.title,
        geminiVoice: 'Kore', geminiFallback: false, speed: 1,
      },
      workerBase,
      allowDynamicCloud: true,
      allowFreeFishLive: true,
      awaitDeviceEnd: true,
    });
    activeRuntimeRef.current = runtime;
    const res = await runtime.previewVoice('Diez segundos. Tres, dos, uno.', {
      onAudioStart: () => {
        if (activeRuntimeRef.current === runtime) setPreviewState({ id: voice.id, status: 'playing' });
      },
    });
    if (activeRuntimeRef.current === runtime) {
      runtime.dispose();
      activeRuntimeRef.current = null;
      setPreviewState(null);
      if (!res.ok) setError(res.error || 'No se pudo reproducir la muestra.');
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--line)] pt-3">
      <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
        Oír reproduce una muestra pública. Probar genera una frase con tu clave.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          maxLength={100}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void runSearch(1, query, language, sortBy); } }}
          placeholder="Buscar por nombre, por ejemplo latina"
          aria-label="Buscar voces en Fish Audio"
          className="h-10 min-w-[160px] flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        />
        <Button
          type="button"
          variant="quiet"
          onClick={() => void runSearch(1, query, language, sortBy)}
          disabled={loading}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          <span>Buscar</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap rounded-full bg-[var(--bg-inset)] p-0.5 text-[11px]">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 font-medium transition-colors ${
                sortBy === opt.id ? 'bg-[var(--bg-elevated)] text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex rounded-full bg-[var(--bg-inset)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setLanguage('es')}
            className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 font-medium ${
              language === 'es' ? 'bg-[var(--bg-elevated)] text-[var(--ink)]' : 'text-[var(--ink-soft)]'
            }`}
          >
            Español
          </button>
          <button
            type="button"
            onClick={() => setLanguage('')}
            className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 font-medium ${
              language === '' ? 'bg-[var(--bg-elevated)] text-[var(--ink)]' : 'text-[var(--ink-soft)]'
            }`}
          >
            Todas
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-[var(--tr-muscle-pain)]" role="alert">{error}</p>}
      {loading && !items && <p className="text-xs text-[var(--ink-soft)]">Cargando voces populares...</p>}
      {items && items.length === 0 && !loading && (
        <p className="text-xs text-[var(--ink-soft)]">No encontramos voces con esa búsqueda.</p>
      )}

      {items && items.length > 0 && (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {items.map((voice) => {
            const isSelected = selectedVoiceId === voice.id;
            const isLoading = previewState?.id === voice.id && previewState.status === 'loading';
            const isPlaying = previewState?.id === voice.id && previewState.status === 'playing';
            const usesText = voice.taskCount > 0 ? `${compactCount.format(voice.taskCount)} usos` : '';
            const meta = [voice.languages.join(', '), usesText, voice.author].filter(Boolean).join(', ');
            return (
              <div key={voice.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {voice.coverImage && (
                    <img src={voice.coverImage} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full object-cover" />
                  )}
                  <div className="min-w-0">
                    <p title={voice.description} className="truncate text-xs font-medium text-[var(--ink)]">{voice.title}</p>
                    <p className="truncate text-[11px] text-[var(--ink-soft)]">{meta || voice.languages.join(', ') || 'Fish Audio'}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => void handlePreview(voice)}
                    className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 text-[11px]"
                  >
                    {isLoading ? <Loader2 size={12} className="animate-spin" /> : isPlaying ? <Square size={10} fill="currentColor" /> : <Volume2 size={12} />}
                    <span>{isLoading ? 'Cargando' : isPlaying ? 'Detener' : voice.sample ? 'Oír' : 'Probar'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant={isSelected ? 'primary' : 'quiet'}
                    onClick={() => { stopPreview(); onSelect({ id: voice.id, title: voice.title }); }}
                    className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap px-3 text-[11px]"
                  >
                    {isSelected ? 'Activa' : 'Usar'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {items && items.length > 0 && (page > 1 || hasMore) && (
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs text-[var(--ink-soft)]">
          <Button
            type="button"
            variant="quiet"
            disabled={page <= 1 || loading}
            onClick={() => void runSearch(page - 1, submitted, language, sortBy)}
            className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap px-2.5 text-xs"
          >
            <ChevronLeft size={14} /> <span>Anterior</span>
          </Button>
          <span>Página {page}</span>
          <Button
            type="button"
            variant="quiet"
            disabled={!hasMore || loading}
            onClick={() => void runSearch(page + 1, submitted, language, sortBy)}
            className="inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap px-2.5 text-xs"
          >
            <span>Siguiente</span> <ChevronRight size={14} />
          </Button>
        </div>
      )}
    </div>
  );
}
