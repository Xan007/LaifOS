import { useState } from 'react';
import { ArrowLeft, ChevronRight, Circle, Dices, Play, Plus, Repeat2, Timer, Volume2, VolumeX } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button, Chip, Input } from '../../components/ui/Controls';
import { beats } from '../../lib/motion';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { recipients } from '../chat/chatConsent';
import { useVault } from '../vault/VaultContext';
import { rhythm } from '../schedule/calendar';
import { BlockRandomizer } from './BlockRandomizer';
import { TodaySheet } from './TodaySheet';
import { clampBlockMax, newBlockTask, type Frequency } from './blockTasks';
import type { BlockVoiceMode } from './useBlockVoiceCoach';
import type { ShortBlock } from './useShortBlock';

type Choice = { kind: 'new' | 'free' } | { kind: 'task'; id: string };
const VOICE_PREF_KEY = 'laifos.block.voice';

function readVoiceEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function BlockPicker({ timer, close }: { timer: ShortBlock; close: () => void }) {
  const reduced = useReducedMotion();
  const { settings } = useVault();
  const hasAi = recipients(settings).length > 0;
  const [choice, pick] = useState<Choice>();
  const [title, name] = useState('');
  const [frequency, repeat] = useState<Frequency>('once');
  const [minutes, duration] = useState(5);
  const [randomMode, setRandomMode] = useState(false);
  const [rollState, setRollState] = useState({ hasRolled: false, spinning: false });
  const [maxFree, setMaxFree] = useState(15);
  const [voiceOn, setVoiceOn] = useState<boolean>(readVoiceEnabled);
  const [all, expand] = useState(false);
  const { tasks, busy, error } = timer;
  const selected = choice?.kind === 'task' ? tasks.find(t => t.id === choice.id) : undefined;
  const creating = choice?.kind === 'new';
  const invalid = creating ? !title.trim() : choice?.kind === 'task' && !selected;
  const heading = !choice ? '¿Qué hacemos?' : creating ? 'Nueva tarea' : '¿Cuánto tiempo?';
  const resolvedVoiceMode: BlockVoiceMode = !voiceOn ? 'off' : hasAi ? 'ai' : 'local';

  function toggleVoice() {
    setVoiceOn((prev) => {
      const next = !prev;
      try { window.localStorage.setItem(VOICE_PREF_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  }

  function resetToChoice(next?: Choice, nextMinutes = 5) {
    setRandomMode(false);
    setRollState({ hasRolled: false, spinning: false });
    duration(nextMinutes);
    pick(next);
  }

  function handleStart(targetMinutes: number, item?: Parameters<ShortBlock['start']>[1]) {
    if (resolvedVoiceMode !== 'off') unlockWorkoutAudio();
    void timer.start(targetMinutes, item, resolvedVoiceMode);
  }

  return <TodaySheet
    title={heading}
    close={() => { if (!busy) close(); }}
    footer={choice ? (
      <div className="app-sheet-actions">
        <Button variant="quiet" disabled={busy} className="app-sheet-actions-start flex items-center gap-1" onClick={() => resetToChoice(undefined)}>
          <ArrowLeft size={16} />Atrás
        </Button>
        <Button
          variant="primary"
          disabled={busy || invalid || (randomMode && (!rollState.hasRolled || rollState.spinning))}
          className="flex items-center gap-2 disabled:opacity-50"
          onClick={() => handleStart(minutes, creating ? newBlockTask(title, frequency, timer.today) : selected)}
        >
          <Play size={14} fill="currentColor" />
          {randomMode && rollState.hasRolled && !rollState.spinning ? `Empezar (${minutes} min)` : 'Empezar'}
        </Button>
      </div>
    ) : undefined}
  >
    <motion.div key={choice?.kind ?? 'list'} className="grid min-w-0 gap-3.5"
      initial={reduced ? false : { x: choice ? 14 : -14, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }} transition={beats.slide}>
      {!choice ? <>
        {tasks.length > 0 && <div className="max-h-[36dvh] overflow-y-auto">
          {tasks.slice(0, all ? undefined : 4).map(item => <Button key={item.id}
            className="flex min-h-12 w-full items-center gap-3 border-b border-[var(--line)] py-2 text-left"
            onClick={() => resetToChoice({ kind: 'task', id: item.id }, item.blockMinutes ?? 5)}>
            {item.timing?.repeat ? <Repeat2 size={16} className="text-[var(--accent)]" /> : <Circle size={15} className="text-[var(--ink-soft)]" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.text}</span>
              {item.timing?.repeat && <span className="text-xs text-[var(--ink-soft)]">{rhythm(item.timing.repeat)}</span>}
            </span>
            {item.blockMinutes && <span className="text-xs text-[var(--ink-soft)]">{item.blockMinutes} min</span>}
            <ChevronRight size={15} />
          </Button>)}
          {!all && tasks.length > 4 && <Button variant="quiet" onClick={() => expand(true)}>Ver todos ({tasks.length})</Button>}
        </div>}
        {timer.recent.length > 0 && <details className="min-w-0 text-[var(--ink-soft)]">
          <summary className="cursor-pointer py-2">Repetir una reciente</summary>
          {timer.recent.map(item => <Button key={item.id} disabled={busy}
            className="flex min-h-11 w-full items-center gap-2 text-left text-[var(--ink)]"
            onClick={() => handleStart(item.blockMinutes ?? 5, newBlockTask(item.text, 'once', timer.today))}>
            <Play size={14} /><span className="min-w-0 flex-1 truncate">{item.text}</span>
            <span className="text-xs">{item.blockMinutes} min</span>
          </Button>)}
        </details>}
        {error && <p role="alert">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          {([['new', Plus, 'Nueva tarea'], ['free', Timer, 'Solo tiempo']] as const).map(([kind, Icon, label]) =>
            <Button key={kind} onClick={() => resetToChoice({ kind }, 5)}
              className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-[var(--bg-inset)] font-medium">
              <Icon size={23} strokeWidth={1.7} className="text-[var(--accent)]" />{label}
            </Button>)}
        </div>
      </> : <>
        {creating && <>
          <Input autoFocus className="today-field" placeholder="Ej. Lavar la loza" maxLength={120}
            value={title} onChange={event => name(event.target.value)} />
          <div role="group" aria-label="Repetir" className="flex gap-1">
            {([['once', 'Una vez'], ['day', 'Diaria'], ['week', 'Semanal']] as const).map(([key, label]) =>
              <Chip key={key} variant="choice" aria-pressed={frequency === key} onClick={() => repeat(key)}>{label}</Chip>)}
          </div>
        </>}
        {choice.kind === 'task' && <p className="wrap-anywhere">{selected?.text ?? 'Esta tarea ya no está pendiente.'}</p>}
        <div role="group" aria-label="Duración" className="flex flex-wrap gap-1">
          {[2, 5, 10, 15].map(n => (
            <Chip key={n} variant="choice" aria-pressed={!randomMode && minutes === n}
              onClick={() => { setRandomMode(false); duration(n); }}>
              {n} min
            </Chip>
          ))}
          <Chip variant="choice" aria-pressed={randomMode}
            className="inline-flex items-center justify-center gap-1"
            onClick={() => {
              setRollState({ hasRolled: false, spinning: false });
              setRandomMode(true);
            }}>
            <Dices size={14} /> Al azar
          </Chip>
        </div>

        {randomMode && (
          <BlockRandomizer
            maxFree={maxFree}
            minutes={minutes}
            onChangeMax={next => setMaxFree(clampBlockMax(next))}
            onSelectMinutes={duration}
            onRollStateChange={setRollState}
          />
        )}

        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-2.5">
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
              {voiceOn ? <Volume2 size={14} className="text-[var(--accent)]" /> : <VolumeX size={14} className="text-[var(--ink-soft)]" />}
              {hasAi ? 'Acompañar con voz IA' : 'Acompañar con voz'}
            </span>
            {voiceOn && hasAi && (
              <span className="mt-0.5 block text-[11px] text-[var(--ink-soft)]">
                Envía esta tarea y minutos a tu IA para guiarte.
              </span>
            )}
          </div>
          <Chip
            aria-pressed={voiceOn}
            className="!min-h-8 shrink-0 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
            onClick={toggleVoice}
          >
            {voiceOn ? 'Sí' : 'No'}
          </Chip>
        </div>

        {error && <p role="alert">{error}</p>}
      </>}
    </motion.div>
  </TodaySheet>;
}
