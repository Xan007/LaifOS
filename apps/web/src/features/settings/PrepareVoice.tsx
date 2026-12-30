import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { motion } from 'motion/react';
import {
  resolveSpokenCueText,
  resolveVoiceProviderOrder,
  workoutCueList,
  type TtsProvider,
  type VoiceSettings,
  type WorkoutVoicePrefs,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { orderedPrepTargets } from '../../lib/voice-engine/prep-targets';
import {
  buildVoiceCacheKey,
  clearVoiceAudioCache,
  formatVoiceBytes,
  getCachedClip,
  getVoiceAudioCacheStats,
} from '../../lib/voice-engine/audio-cache';
import {
  cancelVoicePrep,
  getVoicePrepSnapshot,
  resetVoicePrepNotice,
  startVoicePrep,
  subscribeVoicePrep,
} from '../../lib/voice-engine/voice-prep-manager';

interface Props {
  voice: VoiceSettings;
  geminiApiKeys: readonly string[];
  selectedProvider: TtsProvider;
  workerBase: string;
  prefs: WorkoutVoicePrefs;
  onBeforePrepare?: () => Promise<boolean>;
}

export function PrepareVoice({
  voice,
  geminiApiKeys,
  selectedProvider,
  workerBase,
  prefs,
  onBeforePrepare,
}: Props) {
  const prep = useSyncExternalStore(subscribeVoicePrep, getVoicePrepSnapshot, getVoicePrepSnapshot);
  const [readyCues, setReadyCues] = useState<Set<string>>(() => new Set());
  const [bytes, setBytes] = useState(0);
  const [localRev, setLocalRev] = useState(0);

  const lines = useMemo(() => workoutCueList(prefs), [prefs]);
  const activeProvider = selectedProvider ?? resolveVoiceProviderOrder(voice)[0] ?? 'device';
  const targets = useMemo(
    () => orderedPrepTargets(voice, geminiApiKeys, workerBase),
    [voice, geminiApiKeys, workerBase],
  );
  const target = targets[0] ?? null;
  const backups = targets.slice(1);
  const isDevice = activeProvider === 'device';
  const total = lines.length;
  const busy = prep.status === 'running';
  const missing = Math.max(0, total - readyCues.size);

  useEffect(() => {
    if (busy) return;
    let valid = true;
    void Promise.all([
      target
        ? Promise.all(
            lines.map(async (line) =>
              (await getCachedClip(buildVoiceCacheKey(target.provider, target.cacheVoiceId, resolveSpokenCueText(line, target.cueOverrides), target.speed, target.deliveryStyle), false, line))
                ? line
                : null,
            ),
          )
        : Promise.resolve([]),
      getVoiceAudioCacheStats(),
    ]).then(([hits, stats]) => {
      if (!valid) return;
      setReadyCues(new Set(hits.filter((h): h is string => Boolean(h))));
      setBytes(stats.bytes);
    });
    return () => { valid = false; };
  }, [target, lines, prep.revision, localRev, busy]);

  async function handleStart() {
    if (busy || !target) return;
    if (onBeforePrepare) {
      const ok = await onBeforePrepare();
      if (!ok) return;
    }
    startVoicePrep(target, lines.filter(line => !readyCues.has(line)), backups);
  }

  async function handleClear() {
    if (busy) return;
    resetVoicePrepNotice();
    await clearVoiceAudioCache();
    setLocalRev((n) => n + 1);
  }

  const status = busy
    ? `Preparando ${prep.completed} de ${prep.total} (${prep.providerLabel})`
    : isDevice
      ? 'Voz local'
      : !target
        ? `Falta la clave de ${activeProvider === 'fish' ? 'Fish Audio' : 'Gemini'}`
        : missing > 0
          ? `Faltan ${missing} ${missing === 1 ? 'aviso base' : 'avisos base'} (${target.providerLabel})`
          : `${total} avisos base listos (${target.providerLabel})`;

  if (isDevice && bytes === 0 && !busy && !prep.notice) return null;

  return (
    <div className="border-t border-[var(--line)] pt-3">
      {target && !busy && missing > 0 && (
        <p className="mb-2 text-xs leading-relaxed text-[var(--ink-soft)]">
          Enviar a {[target, ...backups].map(item => item.providerLabel).join(' → ')}
          {' '}{lines.filter(line => !readyCues.has(line)).map(line => '“' + resolveSpokenCueText(line, target.cueOverrides) + '”').join(', ')}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm">
        <span role="status" className="mr-auto text-[var(--ink-soft)] tabular-nums">
          {status}{bytes > 0 && ` (${formatVoiceBytes(bytes)})`}
        </span>
        {busy ? (
          <Button type="button" variant="quiet" className="min-h-11 shrink-0 px-2! text-xs sm:text-sm" onClick={cancelVoicePrep}>
            Cancelar
          </Button>
        ) : !isDevice && missing > 0 ? (
          <Button
            type="button"
            variant="quiet"
            disabled={!target}
            className="min-h-11 shrink-0 px-2! text-xs sm:text-sm"
            onClick={() => void handleStart()}
          >
            Preparar
          </Button>
        ) : null}
        {bytes > 0 && !busy && (
          <Button type="button" variant="quiet" onClick={() => void handleClear()} className="min-h-11 shrink-0 px-2! text-xs">
            Limpiar
          </Button>
        )}
      </div>

      {busy && prep.total > 0 && (
        <div
          role="progressbar"
          aria-label="Avisos preparados en segundo plano"
          aria-valuenow={prep.completed}
          aria-valuemax={prep.total}
          className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--bg-inset)]"
        >
          <motion.div
            className="h-full origin-left bg-[var(--accent)]"
            animate={{ scaleX: prep.completed / prep.total }}
          />
        </div>
      )}

      {prep.notice && <p className="mt-1 text-xs text-[var(--ink-soft)]">{prep.notice}</p>}
    </div>
  );
}
