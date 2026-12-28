import { useEffect, useRef, useState } from 'react';
import { Loader2, Pencil, Play, RotateCw, Square } from 'lucide-react';
import { resolveSpokenCueText } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { buildVoiceCacheKey, getCachedClip } from '../../lib/voice-engine/audio-cache';
import { playPcm24kBuffer, stopActiveVoicePlayback, unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { regenerateSingleVoiceCue, type VoicePrepTarget } from '../../lib/voice-engine/voice-prep-manager';

interface Props {
  lines: readonly string[];
  readyCues: ReadonlySet<string>;
  target: VoicePrepTarget | null;
  busy: boolean;
  cueOverrides?: Readonly<Record<string, string>>;
  onChangeCueOverride: (canonicalCue: string, nextText: string) => Promise<boolean>;
  onBeforeRegenerate?: () => Promise<boolean>;
}

export function VoiceCueList({
  lines,
  readyCues,
  target,
  busy,
  cueOverrides,
  onChangeCueOverride,
  onBeforeRegenerate,
}: Props) {
  const [playingCue, setPlayingCue] = useState<string | null>(null);
  const [regenCue, setRegenCue] = useState<string | null>(null);
  const [editingCue, setEditingCue] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [rowError, setRowError] = useState<string | null>(null);
  const playAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    playAbortRef.current?.abort();
    stopActiveVoicePlayback();
  }, []);

  async function handlePlay(cue: string) {
    if (!target) return;
    if (playingCue === cue) {
      playAbortRef.current?.abort();
      stopActiveVoicePlayback();
      setPlayingCue(null);
      return;
    }
    playAbortRef.current?.abort();
    stopActiveVoicePlayback();
    unlockWorkoutAudio();
    setRowError(null);

    const controller = new AbortController();
    playAbortRef.current = controller;
    setPlayingCue(cue);
    const key = buildVoiceCacheKey(target.provider, target.cacheVoiceId, resolveSpokenCueText(cue, cueOverrides), target.speed);
    const pcm = await getCachedClip(key, false, cue);
    if (controller.signal.aborted) return;
    if (!pcm) {
      playAbortRef.current = null;
      setPlayingCue(null);
      setRowError('Este aviso aún no está en caché.');
      return;
    }
    const rate = target.provider === 'fish' && target.fishModel === 's3-pro' ? 1 : target.speed;
    await playPcm24kBuffer(pcm, 0.95, controller.signal, undefined, rate, { cacheKey: key });
    if (playAbortRef.current === controller) {
      playAbortRef.current = null;
      setPlayingCue(null);
    }
  }

  async function handleRegenerate(cue: string, customText?: string) {
    if (!target || busy || regenCue) return;
    setRowError(null);
    if (customText === undefined && onBeforeRegenerate) {
      const ok = await onBeforeRegenerate();
      if (!ok) return;
    }
    setRegenCue(cue);
    const spoken = customText !== undefined
      ? (customText.trim() || cue)
      : resolveSpokenCueText(cue, cueOverrides);
    const res = await regenerateSingleVoiceCue(target, cue, spoken);
    setRegenCue(null);
    if (!res.ok) {
      setRowError(res.error || 'No se pudo regenerar este aviso.');
      return;
    }
    if (customText !== undefined && !(await onChangeCueOverride(cue, customText))) return;
    setEditingCue(null);
  }

  function startEdit(cue: string) {
    setRowError(null);
    if (editingCue === cue) {
      setEditingCue(null);
      return;
    }
    setEditingCue(cue);
    setDraftText(resolveSpokenCueText(cue, cueOverrides));
  }

  return (
    <div className="space-y-1 pt-1">
      {rowError && <p role="alert" className="text-xs text-[var(--tr-muscle-pain)]">{rowError}</p>}
      <ul className="divide-y divide-[var(--line)]">
        {lines.map((cue) => {
          const isReady = readyCues.has(cue);
          const isPlaying = playingCue === cue;
          const isRegen = regenCue === cue;
          const isEditing = editingCue === cue;
          const spoken = resolveSpokenCueText(cue, cueOverrides);
          const hasCustom = spoken !== cue;

          return (
            <li key={cue} className="py-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 shrink-0 rounded-full ${isReady ? 'bg-[var(--accent)]' : 'bg-[var(--line)]'}`}
                  />
                  <div className="min-w-0">
                    <span className="block truncate text-xs text-[var(--ink)]">{cue}</span>
                    {hasCustom && (
                      <span className="block truncate text-[11px] text-[var(--ink-soft)]">
                        Texto: “{spoken}”
                      </span>
                    )}
                  </div>
                </div>
                {target && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconButton
                      type="button"
                      aria-label={isPlaying ? `Detener ${cue}` : `Escuchar ${cue}`}
                      disabled={!isReady || isRegen}
                      onClick={() => void handlePlay(cue)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                    >
                      {isPlaying ? <Square className="size-3" fill="currentColor" /> : <Play className="size-3.5" />}
                    </IconButton>
                    <IconButton
                      type="button"
                      aria-label={`Editar texto de ${cue}`}
                      disabled={busy || Boolean(regenCue)}
                      onClick={() => startEdit(cue)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                    >
                      <Pencil className="size-3.5" />
                    </IconButton>
                    <IconButton
                      type="button"
                      aria-label={`Regenerar ${cue}`}
                      disabled={busy || Boolean(regenCue)}
                      onClick={() => void handleRegenerate(cue)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                    >
                      {isRegen ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCw className="size-3.5" />}
                    </IconButton>
                  </div>
                )}
              </div>

              {isEditing && target && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-3.5">
                  <input
                    type="text"
                    maxLength={120}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    aria-label={`Texto enviado al proveedor para ${cue}`}
                    placeholder={cue}
                    className="h-9 min-w-[160px] flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--ink)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busy || Boolean(regenCue)}
                    onClick={() => void handleRegenerate(cue, draftText)}
                    className="h-9 px-3 text-xs"
                  >
                    Regenerar
                  </Button>
                  {hasCustom && (
                    <Button
                      type="button"
                      variant="quiet"
                      disabled={busy || Boolean(regenCue)}
                      onClick={() => void handleRegenerate(cue, '')}
                      className="h-9 px-2.5 text-xs"
                    >
                      Original
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
