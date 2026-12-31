import { isDemo } from '../../lib/isDemo';
import { LiveCommentChoice } from './LiveCommentChoice';
import type { LiveCommentControl } from './hooks/useLiveComments';
import { CountdownChoice } from './CountdownChoice';
import { useContext, useState, useSyncExternalStore } from 'react';
import { ArrowRight, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  WORKOUT_COACH_PRESET_LABELS,
  detectWorkoutCoachPreset,
  type WorkoutAudioMode,
  type WorkoutCoachPreset,
  type WorkoutSecPerRep,
  type WorkoutVoicePrefs,
} from '@laifos/core';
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
  comments,
  prefs,
  showAutoFlow = false,
  engineLabel,
  vaultLocked,
  onPreview, previewing, previewProvider,
  onUpdate, onPreset, onRepeat,
}: {
  onPreset?: (preset: WorkoutCoachPreset) => void;
  onRepeat?: () => void;
  comments?: LiveCommentControl;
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
    <div className="voice-controls no-scrollbar space-y-2 p-1 text-sm md:max-h-[65svh] md:overflow-y-auto">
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

      {prefs.mode === 'voice' && onPreset && (() => {
        const activePreset = detectWorkoutCoachPreset(prefs);
        return (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[13px] font-medium text-[var(--ink-soft)]">Estilo del coach</span>
              {!activePreset && (
                <span className="text-[11px] text-[var(--ink-soft)]">Personalizado</span>
              )}
            </div>
            <VoiceSelector<string>
              label="Estilo del coach"
              value={activePreset ?? ''}
              change={(value) => onPreset(value as WorkoutCoachPreset)}
              items={(Object.keys(WORKOUT_COACH_PRESET_LABELS) as WorkoutCoachPreset[]).map((id) => ({
                id,
                label: WORKOUT_COACH_PRESET_LABELS[id],
              }))}
            />
          </div>
        );
      })()}
      {prefs.mode === 'voice' && onRepeat && (
        <button
          type="button"
          onClick={onRepeat}
          className="tr-press inline-flex min-h-9 w-full cursor-pointer items-center justify-start gap-2 rounded-xl px-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
        >
          <RotateCcw size={13} className="shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
          Repetir lo último
        </button>
      )}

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
      <CountdownChoice prefs={prefs} change={onUpdate} />
      {isDemo && !comments && prefs.mode === 'voice' && !vaultLocked && (
        <p className="border-t border-[var(--line)] px-1 pt-3 text-xs text-[var(--ink-soft)]">
          Para probar comentarios con IA, abre tu bóveda y configura un modelo en Integraciones.
        </p>
      )}
      {comments && !vaultLocked && <LiveCommentChoice control={comments} />}
      {showAutoFlow && (
        <div className="space-y-1.5 border-t border-[var(--line)] pt-1.5">
          <QuickToggle
            label="Modo manos libres"
            hint="Cuenta repeticiones y empieza el descanso"
            checked={prefs.autoFlow}
            onToggle={() => onUpdate({ autoFlow: !prefs.autoFlow })}
          />
          {prefs.autoFlow && (
            <div className="space-y-1 px-1">
              <VoiceSelector<string>
                label="Segundos por repetición"
                value={String(prefs.secPerRep)}
                change={(v) => onUpdate({ secPerRep: Number(v) as WorkoutSecPerRep })}
                items={[
                  { id: '3', label: '3 s' },
                  { id: '4', label: '4 s' },
                  { id: '5', label: '5 s' },
                ]}
              />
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
        aria-label={'Voz y sonidos: ' + mode + (comments?.active ? ', IA activa' : '')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="tr-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-full bg-[var(--bg-inset)] px-2 text-xs text-[var(--ink)] sm:px-3"
      >
        {prefs.mode === 'muted' ? <VolumeX size={15} /> : <Volume2 size={15} />}
        <span className="sm:hidden">Voz</span>
        <span className="hidden sm:inline">{mode}</span>
        {comments?.active && <span className="font-medium text-[var(--accent)]">IA</span>}
      </button>
      <Popover compact size="sm" desktopAlign="end" open={open} onClose={close} label="Voz y sonidos">
        {content}
      </Popover>
    </div>
  );
}
