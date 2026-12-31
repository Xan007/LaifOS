import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  DEFAULT_COACH_PROMPT,
  DELIVERY_STYLE_PRESETS,
  resolveCheerLines,
  resolveDeliveryStyle,
  resolveSpokenCueText,
  resolveVoiceProviderOrder,
  workoutCueList,
  type UserSettings,
  type VoiceSettings,
  type WorkoutVoicePrefs,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { VoiceSelector } from '../../components/ui/VoiceSelector';
import { orderedPrepTargets } from '../../lib/voice-engine/prep-targets';
import {
  coachPackPrompt,
  coachSystemPrompt,
  generateCoachPack,
  phraseSlots,
} from '../../lib/voice-engine/workout-phrases';
import { cancelVoicePrep, getVoicePrepSnapshot, startVoicePrep, subscribeVoicePrep } from '../../lib/voice-engine/voice-prep-manager';
import { recipients } from '../chat/chatConsent';
import { formatAiError } from '../../lib/ai/format-error';

interface Props {
  settings: UserSettings;
  prefs: WorkoutVoicePrefs;
  voice: VoiceSettings;
  geminiKeys: readonly string[];
  workerBase: string;
  save: (voice: VoiceSettings) => Promise<boolean>;
  onIntegrations: () => void;
}

export function WorkoutPhrases({ settings, prefs, voice, geminiKeys, workerBase, save, onIntegrations }: Props) {
  const [coachPrompt, setCoachPrompt] = useState(() => voice.coachPrompt ?? DEFAULT_COACH_PROMPT);
  const [deliveryStyle, setDeliveryStyle] = useState(() => resolveDeliveryStyle(voice));
  const [draft, setDraft] = useState<{ cues: Record<string, string>; cheers: string[] }>();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const prep = useSyncExternalStore(subscribeVoicePrep, getVoicePrepSnapshot, getVoicePrepSnapshot);

  const lines = workoutCueList(prefs);
  const slots = phraseSlots.filter(cue => lines.includes(cue));
  const systemText = coachSystemPrompt(coachPrompt);
  const userText = coachPackPrompt(slots, true, deliveryStyle);
  const route = recipients(settings);
  const targets = orderedPrepTargets(voice, geminiKeys, workerBase);
  const local = resolveVoiceProviderOrder(voice)[0] === 'device';
  const busy = prep.status === 'running';
  const signature = slots.join('|');
  const activePreset = DELIVERY_STYLE_PRESETS.find((p) => p.value === deliveryStyle)?.id ?? '';
  const styleDirty =
    coachPrompt.trim() !== (voice.coachPrompt ?? DEFAULT_COACH_PROMPT).trim() ||
    deliveryStyle.trim() !== resolveDeliveryStyle(voice);

  useEffect(() => {
    setDraft(undefined);
    setLoading(false);
    return () => pending.current?.abort();
  }, [signature]);

  async function saveStyleOnly() {
    if (saving || busy) return;
    setSaving(true);
    setMessage('');
    try {
      const next: VoiceSettings = {
        ...voice,
        coachPrompt: coachPrompt.trim() === DEFAULT_COACH_PROMPT ? undefined : coachPrompt.trim() || undefined,
        deliveryStyle: deliveryStyle.trim() || undefined,
      };
      if (await save(next)) setMessage('Prompt y entonación guardados.');
    } finally {
      setSaving(false);
    }
  }

  async function generate() {
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setMessage('');
    try {
      const pack = await generateCoachPack(settings, slots, systemText, userText, true, controller.signal);
      if (!controller.signal.aborted) {
        setDraft({ cues: pack.cues, cheers: pack.cheers ?? [...resolveCheerLines(voice)] });
      }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(formatAiError(error));
    } finally {
      if (pending.current === controller) setLoading(false);
    }
  }

  async function apply() {
    if (!draft || saving || busy) return;
    const cleanCheers = draft.cheers.map((c) => c.trim()).filter(Boolean).slice(0, 12);
    const cheerOverrides: Record<string, string> = {};
    cleanCheers.forEach((line, i) => { cheerOverrides[`cheer:${i}`] = line; });
    const next: VoiceSettings = {
      ...voice,
      coachPrompt: coachPrompt.trim() === DEFAULT_COACH_PROMPT ? undefined : coachPrompt.trim() || undefined,
      deliveryStyle: deliveryStyle.trim() || undefined,
      cueOverrides: { ...voice.cueOverrides, ...draft.cues, ...cheerOverrides },
      cheerLines: cleanCheers.length > 0 ? cleanCheers : undefined,
    };
    const ordered = orderedPrepTargets(next, geminiKeys, workerBase);
    const prepLines = [...lines, ...cleanCheers.map((_, i) => `cheer:${i}`)];
    setSaving(true);
    try {
      if (!(await save(next))) return;
      if (pending.current?.signal.aborted) return;
      if (ordered.length && !startVoicePrep(ordered[0], prepLines, ordered.slice(1))) {
        setMessage('Ya hay una preparación en curso. Reintenta al terminar.');
        return;
      }
      setDraft(undefined);
      setMessage(local ? 'Frases y porras listas con la voz local.' : '');
    } finally {
      setSaving(false);
    }
  }

  if (!slots.length) return <p className="py-2 text-xs">Activa los avisos de entrenamiento para generar frases.</p>;
  if (!route.length) return <Button type="button" variant="quiet" onClick={onIntegrations}>Configurar modelo de IA</Button>;
  if (!local && !targets.length) return <p className="py-2 text-xs">Falta la clave de voz. Revisa Configurar voz.</p>;

  return (
    <div className="space-y-3 py-2 text-[13px]">
      {busy ? (
        <div className="flex items-center justify-between">
          <span role="status">{prep.providerLabel} — {prep.completed}/{prep.total}</span>
          <Button type="button" variant="quiet" onClick={cancelVoicePrep}>Cancelar</Button>
        </div>
      ) : draft ? (
        <>
          {local ? <p>Voz local</p> : <ProviderInfo voice route={targets.map(t => t.providerLabel).join(' → ')} />}
          {!local && targets.length > 1 && <p>Si hay demora, dos proveedores pueden cobrar por la misma frase.</p>}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--ink-soft)]">Avisos del entreno</p>
            {slots.map(cue => (
              <label key={cue} className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-xs text-[var(--ink-soft)]">{cue}</span>
                <input value={draft.cues[cue] ?? ''} maxLength={72} disabled={saving}
                  className="min-h-11 min-w-0 flex-1 rounded-xl bg-[var(--bg-inset)] px-3"
                  onChange={e => setDraft({ ...draft, cues: { ...draft.cues, [cue]: e.target.value } })} />
              </label>
            ))}
          </div>
          <div className="space-y-2 border-t border-[var(--line)] pt-3">
            <p className="text-xs font-medium text-[var(--ink-soft)]">Porras durante el ejercicio</p>
            {draft.cheers.map((line, i) => (
              <input key={i} value={line} maxLength={90} disabled={saving} aria-label={`Porra ${i + 1}`}
                className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3"
                onChange={e => {
                  const nextCheers = [...draft.cheers];
                  nextCheers[i] = e.target.value;
                  setDraft({ ...draft, cheers: nextCheers });
                }} />
            ))}
          </div>
          {!local && <p className="text-xs text-[var(--ink-soft)]">
            También se preparan los avisos pendientes de {lines.filter(line => !slots.includes(line))
              .map(line => resolveSpokenCueText(line, voice.cueOverrides)).join(', ')}
          </p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="quiet" disabled={saving} onClick={() => setDraft(undefined)}>Volver</Button>
            <Button type="button" variant="primary" disabled={saving || slots.some(cue => !draft.cues[cue]?.trim())} onClick={apply}>
              {local ? 'Guardar' : 'Guardar y preparar'}
            </Button>
          </div>
        </>
      ) : (
        <>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--ink-soft)]">Prompt del entrenador (cómo te habla)</span>
            <textarea
              rows={3}
              maxLength={600}
              value={coachPrompt}
              onChange={(e) => setCoachPrompt(e.target.value)}
              placeholder={DEFAULT_COACH_PROMPT}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </label>
          <div className="space-y-1.5">
            <VoiceSelector
              label="Entonación (Gemini TTS y Fish Audio)"
              value={activePreset}
              change={(id) => {
                const preset = DELIVERY_STYLE_PRESETS.find((p) => p.id === id);
                if (preset) setDeliveryStyle(preset.value);
              }}
              items={DELIVERY_STYLE_PRESETS.map((p) => ({ id: p.id, label: p.label }))}
            />
            <input
              type="text"
              maxLength={180}
              value={deliveryStyle}
              onChange={(e) => setDeliveryStyle(e.target.value)}
              aria-label="Instrucción de entonación"
              placeholder="Ej. Cálido y cercano, pausado, sin gritar"
              className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
          <ProviderInfo route={route.map(r => r.model + (r.viaWorker ? ' vía Worker' : '')).join(' → ')} />
          <div className="flex flex-wrap items-center gap-2">
            {loading
              ? <Button type="button" variant="quiet" onClick={() => pending.current?.abort()}>Cancelar</Button>
              : <Button type="button" variant="primary" onClick={generate}>Generar frases y porras</Button>}
            {styleDirty && !loading && (
              <Button type="button" variant="quiet" disabled={saving} onClick={saveStyleOnly}>
                {saving ? 'Guardando…' : 'Guardar estilo'}
              </Button>
            )}
          </div>
        </>
      )}
      {(message || (!busy && prep.notice)) && <p role="status" className="text-xs">{message || prep.notice}</p>}
    </div>
  );
}
