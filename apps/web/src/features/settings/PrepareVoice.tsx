import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { motion } from 'motion/react';
import {
  resolveCheerLines,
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
  const [primaryReady, setPrimaryReady] = useState<Set<string>>(() => new Set());
  const [backupCount, setBackupCount] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [localRev, setLocalRev] = useState(0);

  const cheers = useMemo(() => prefs.cheers && !prefs.minimal
    ? resolveCheerLines(voice).map((line, i) => ['cheer:' + i, line] as const) : [], [prefs.cheers, prefs.minimal, voice]);
  const lines = useMemo(() => [...workoutCueList(prefs), ...cheers.map(([slot]) => slot)], [prefs, cheers]);
  const activeProvider = selectedProvider ?? resolveVoiceProviderOrder(voice)[0] ?? 'device';
  const targets = useMemo(
    () => orderedPrepTargets(voice, geminiApiKeys, workerBase).map(item => ({
      ...item, cueOverrides: { ...item.cueOverrides, ...Object.fromEntries(cheers) },
    })),
    [voice, geminiApiKeys, workerBase, cheers],
  );
  const target = targets[0] ?? null;
  const backups = targets.slice(1);
  const isDevice = activeProvider === 'device';
  const total = lines.length;
  const busy = prep.status === 'running';
  const missingPrimary = Math.max(0, total - primaryReady.size);
  const missing = Math.max(0, total - readyCues.size);

  useEffect(() => {
    if (busy) return;
    let valid = true;
    void Promise.all([
      target
        ? Promise.all(
            lines.map(async line => {
              for (const candidate of targets) {
                const text = resolveSpokenCueText(line, candidate.cueOverrides);
                const key = buildVoiceCacheKey(candidate.provider, candidate.cacheVoiceId, text,
                  candidate.speed, candidate.deliveryStyle);
                if (await getCachedClip(key, false, line)) return { line, backup: candidate !== target };
              }
              return null;
            }),
          )
        : Promise.resolve([]),
      getVoiceAudioCacheStats(),
    ]).then(([hits, stats]) => {
      if (!valid) return;
      setReadyCues(new Set(hits.flatMap(hit => hit ? [hit.line] : [])));
      setPrimaryReady(new Set(hits.flatMap(hit => hit && !hit.backup ? [hit.line] : [])));
      setBackupCount(hits.filter(hit => hit?.backup).length);
      setBytes(stats.bytes);
    });
    return () => { valid = false; };
  }, [target, targets, lines, prep.revision, localRev, busy]);

  async function handleStart() {
    if (busy || !target) return;
    if (onBeforePrepare) {
      const ok = await onBeforePrepare();
      if (!ok) return;
    }
    startVoicePrep(target, lines.filter(line => !primaryReady.has(line)), backups);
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
          : backupCount > 0
            ? `${backupCount} ${backupCount === 1 ? 'aviso usando respaldo' : 'avisos usando respaldo'} (${target.providerLabel} sin preparar)`
            : `${total} avisos listos (${target.providerLabel})`;

  if (isDevice && bytes === 0 && !busy && !prep.notice) return null;

  return (
    <div className="border-t border-[var(--line)] pt-3">
      {target && !busy && missingPrimary > 0 && (
        <div className="mb-2 text-xs leading-relaxed text-[var(--ink-soft)]">
          <ProviderInfo voice route={[target, ...backups].map(item => item.providerLabel).join(' → ')} />
          {backups.length > 0 && <p>Si hay demora, dos proveedores pueden cobrar por el mismo aviso.</p>}
          <details><summary className="cursor-pointer py-2">Ver avisos que se enviarán ({missingPrimary})</summary>
          {lines.filter(line => !primaryReady.has(line)).map(line => '“' + resolveSpokenCueText(line, target.cueOverrides) + '”').join(', ')}.
          </details>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm">
        <span role="status" className="mr-auto text-[var(--ink-soft)] tabular-nums">
          {status}{bytes > 0 && ` (${formatVoiceBytes(bytes)})`}
        </span>
        {busy ? (
          <Button type="button" variant="quiet" className="min-h-11 shrink-0 px-2! text-xs sm:text-sm" onClick={cancelVoicePrep}>
            Cancelar
          </Button>
        ) : !isDevice && missingPrimary > 0 ? (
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
