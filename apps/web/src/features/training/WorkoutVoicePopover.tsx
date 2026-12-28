import { useContext, useState, useSyncExternalStore } from 'react';
import { ArrowRight, Play, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { WorkoutAudioMode, WorkoutSecPerRep, WorkoutVoicePrefs } from '@laifos/core';
import { MotionSheet } from '../../components/ui/MotionSheet';
import { Popover } from '../../components/ui/Popover';
import { VoiceSelector } from '../../components/ui/VoiceSelector';
import { useSheetMotion } from '../../components/ui/hooks/useSheetMotion';
import { SPRING_TACTILE } from '../../lib/motion';
import { getVoicePrepSnapshot, subscribeVoicePrep } from '../../lib/voice-engine/voice-prep-manager';
import { playWorkoutSound } from '../../lib/workout-audio';
import { VoiceNavigation } from './VoiceNavigation';

function formatHumanEngineLabel(engineLabel: string, mode: WorkoutAudioMode): string {
  if (mode === 'muted') return 'Silencio';
  if (mode === 'beeps') return 'Tonos del sistema';
  const trimmed = engineLabel.trim();
  if (!trimmed || /^dispositivo$/i.test(trimmed) || /^voz del dispositivo$/i.test(trimmed)) {
    return 'Voz del sistema';
  }
  return trimmed;
}

function QuickToggle({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex min-h-11 w-full cursor-pointer touch-manipulation items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--bg-inset)]"
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-[var(--ink)]">{label}</span>
        {hint && (
          <span className="block text-[11px] leading-snug text-[var(--ink-soft)]">{hint}</span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={
          checked
            ? 'w-10 shrink-0 rounded-full bg-[var(--accent)] p-0.5 transition-colors'
            : 'w-10 shrink-0 rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-0.5 transition-colors'
        }
      >
        <motion.span
          initial={false}
          animate={{ x: checked ? 16 : 0 }}
          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
          className={
            checked
              ? 'block size-5 rounded-full bg-[var(--accent-ink)]'
              : 'block size-5 rounded-full bg-[var(--ink-soft)]'
          }
        />
      </span>
    </button>
  );
}

export function WorkoutVoicePopover({
  prefs,
  showAutoFlow = false,
  engineLabel,
  vaultLocked,
  onPreview, previewing, previewProvider,
  onUpdate,
}: {
  prefs: WorkoutVoicePrefs;
  showAutoFlow?: boolean;
  engineLabel: string;
  vaultLocked?: boolean;
  previewing?: boolean;
  previewProvider?: string;
  onPreview?: () => void;
  onUpdate: (patch: Partial<WorkoutVoicePrefs>) => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => {
    if (previewing) onPreview?.();
    setOpen(false);
  };
  const { desktop } = useSheetMotion(close);
  const openVoiceSettings = useContext(VoiceNavigation);
  const prep = useSyncExternalStore(subscribeVoicePrep, getVoicePrepSnapshot, getVoicePrepSnapshot);
  const mode = prefs.mode === 'voice' ? 'Voz' : prefs.mode === 'beeps' ? 'Tonos' : 'Silencio';
  const footerStatus =
    prep.status === 'running'
      ? `Preparando ${prep.completed}/${prep.total}…`
      : formatHumanEngineLabel(engineLabel, prefs.mode);

  const handlePreview = () => {
    if (onPreview) {
      onPreview();
      return;
    }
    void playWorkoutSound('start', 1, prefs);
  };

  const content = (
    <div className="voice-controls space-y-2 p-1 text-sm">
      <VoiceSelector<WorkoutAudioMode>
        label="Modo de audio"
        value={prefs.mode}
        change={(value) => onUpdate({ mode: value })}
        items={[
          { id: 'voice', label: 'Voz' },
          { id: 'beeps', label: 'Tonos' },
          { id: 'muted', label: 'Silencio' },
        ]}
      />

      {prefs.mode !== 'muted' && (
        <div className="flex min-h-10 items-center gap-2 px-1.5 text-[13px]">
          <span className="shrink-0 text-[var(--ink-soft)]">Volumen</span>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volumen"
            value={Math.round(prefs.volume * 100)}
            onChange={(e) => onUpdate({ volume: Number(e.target.value) / 100 })}
            className="h-9 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-8 shrink-0 text-right text-xs tabular-nums text-[var(--ink-soft)]">
            {Math.round(prefs.volume * 100)}%
          </span>
          <button
            type="button"
            onClick={handlePreview}
            className="tr-press inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--ink)] hover:text-[var(--accent)]"
          >
            <Play size={11} aria-hidden="true" />
            {previewing ? 'Detener' : 'Probar'}
          </button>
        </div>
      )}

      {prefs.mode === 'voice' && previewProvider && previewProvider !== 'device' && (
        <p className="px-2 text-xs text-[var(--ink-soft)]">
          Probar enviará «Tres, dos, uno.» a {previewProvider === 'fish' ? 'Fish Audio' : 'Gemini'}.
        </p>
      )}
      {showAutoFlow && (
        <div className="space-y-1.5 border-t border-[var(--line)] pt-1.5">
          <QuickToggle
            label="Modo manos libres"
            hint="Cuenta las reps y pasa al descanso solo"
            checked={prefs.autoFlow}
            onToggle={() => onUpdate({ autoFlow: !prefs.autoFlow })}
          />
          {prefs.autoFlow && (
            <div className="space-y-1 px-1">
              <VoiceSelector<string>
                label="Ritmo por rep"
                value={String(prefs.secPerRep)}
                change={(v) => onUpdate({ secPerRep: Number(v) as WorkoutSecPerRep })}
                items={[
                  { id: '3', label: '3 s' },
                  { id: '4', label: '4 s' },
                  { id: '5', label: '5 s' },
                ]}
              />
              <p className="text-center text-[11px] text-[var(--ink-faint)]">por rep</p>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] px-2 pt-2 text-xs">
        <span className="truncate tabular-nums text-[var(--ink-soft)]">{footerStatus}</span>
        {!vaultLocked && openVoiceSettings && (
          <button
            type="button"
            onClick={() => {
              close();
              openVoiceSettings();
            }}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg font-medium text-[var(--accent)] hover:underline"
          >
            Ajustes de voz
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative" data-voice-panel={open && desktop ? 'open' : undefined}>
      <button
        type="button"
        aria-label={'Voz y sonidos: ' + mode}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="tr-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-full bg-[var(--bg-inset)] px-2 text-xs text-[var(--ink)] sm:px-3"
      >
        {prefs.mode === 'muted' ? <VolumeX size={15} /> : <Volume2 size={15} />}
        <span className="hidden sm:inline">{mode}</span>
      </button>
      {desktop ? (
        <Popover compact desktopAlign="end" open={open} onClose={close} label="Voz y sonidos">
          {content}
        </Popover>
      ) : (
        <MotionSheet size="sm" open={open} onClose={close} label="Voz y sonidos">
          <div className="px-4 pb-4">{content}</div>
        </MotionSheet>
      )}
    </div>
  );
}
