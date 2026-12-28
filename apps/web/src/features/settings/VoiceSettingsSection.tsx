import { useState } from 'react';
import { ArrowDown, ArrowUp, AudioLines, ChevronDown } from 'lucide-react';
import {
  GEMINI_TTS_VOICES,
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveVoiceProviderOrder,
  upsertSavedFishVoice,
  type FishModel,
  type TtsProvider,
  type VoiceSettings,
} from '@laifos/core';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { Choice } from '../../components/ui/Choice';
import { IconButton } from '../../components/ui/Controls';
import { MotionSheet } from '../../components/ui/MotionSheet';
import { LocalVoiceChoice } from './LocalVoiceChoice';
import type { useVoicePreview } from './useVoicePreview';
import { FishVoicePicker } from './FishVoicePicker';
import { MultiKeyField } from './MultiKeyField';
import { SavedFishVoicesBar } from './SavedFishVoicesBar';

interface Props {
  preview: ReturnType<typeof useVoicePreview>;
  voice: VoiceSettings;
  geminiApiKeys: readonly string[];
  savedGeminiCount: number;
  selectedProvider: TtsProvider;
  onChange: (next: VoiceSettings) => void;
  onChangeGeminiApiKeys: (keys: string[]) => void;
  onIntegrations: () => void;
}

const PROVIDER_META: Record<TtsProvider, { label: string }> = {
  fish: { label: 'Fish Audio' },
  gemini: { label: 'Gemini' },
  device: { label: 'Voz del sistema' },
};

export function VoiceSettingsSection({
  preview, voice, geminiApiKeys, savedGeminiCount, selectedProvider,
  onChange, onChangeGeminiApiKeys, onIntegrations,
}: Props) {
  const order = resolveVoiceProviderOrder(voice);
  const [pickerOpen, setPickerOpen] = useState(false);
  const cleanGeminiKeys = resolveProviderApiKeys(undefined, geminiApiKeys);
  const { renderTestBtn, stopTest, workerBase, statusMsg } = preview;

  function patch(partial: Partial<VoiceSettings>) {
    stopTest();
    onChange({ ...voice, ...partial });
  }

  function moveProvider(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    patch({
      provider: next[0]!,
      providerOrder: next,
      geminiFallback: next.indexOf('gemini') < next.indexOf('device'),
    });
  }

  const fishRows = voice.fishApiKeys ?? (voice.fishApiKey ? [voice.fishApiKey] : ['']);
  const fishClean = resolveFishApiKeys(voice);
  const fishReady = fishClean.length > 0;
  const geminiReady = cleanGeminiKeys.length > 0;
  const providerStatus = (p: TtsProvider) =>
    p === 'fish'
      ? fishReady
        ? (voice.fishVoiceName || (fishClean.length > 1 ? `${fishClean.length} llaves` : 'Listo'))
        : 'Sin clave'
      : p === 'gemini'
        ? geminiReady
          ? (cleanGeminiKeys.length > 1 ? `${voice.geminiVoice} (${cleanGeminiKeys.length})` : voice.geminiVoice)
          : 'Sin clave'
        : 'Local';

  const active = order.includes(selectedProvider) ? selectedProvider : (order[0] ?? 'device');
  const fish = active === 'fish';
  const gemini = active === 'gemini';
  const ready = fish ? fishReady : !gemini || geminiReady;

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {order.map((p, idx) => {
            const isSelected = p === active;
            const isReady = p === 'device' || (p === 'fish' ? fishReady : geminiReady);
            return (
              <li key={p} className="flex items-center justify-between gap-2 py-1.5">
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => { if (idx !== 0) moveProvider(idx, -idx); }}
                  className={`flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl px-2 text-left transition-colors ${
                    isSelected ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]/60'
                  }`}
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-medium text-[var(--ink)]">{PROVIDER_META[p].label}</span>
                    <span className="text-[11px] text-[var(--ink-soft)]">
                      {idx === 0 ? 'Principal' : `#${idx + 1}`}
                    </span>
                  </span>
                  <span className={`max-w-[36%] shrink-0 truncate text-xs ${isReady ? 'text-[var(--accent)]' : 'text-[var(--ink-faint)]'}`}>
                    {providerStatus(p)}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    type="button"
                    aria-label={`Subir ${PROVIDER_META[p].label}`}
                    disabled={idx === 0}
                    onClick={() => moveProvider(idx, -1)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" />
                  </IconButton>
                  <IconButton
                    type="button"
                    aria-label={`Bajar ${PROVIDER_META[p].label}`}
                    disabled={idx === order.length - 1}
                    onClick={() => moveProvider(idx, 1)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        {fish && (
          <div className="space-y-1">
            <MultiKeyField
              idPrefix="key-fish-audio"
              label="API Key de Fish Audio"
              keys={fishRows}
              onChange={(rows) => patch({
                fishApiKey: rows.find((k) => k.trim())?.trim() || undefined,
                fishApiKeys: rows,
              })}
              placeholder="Clave de Fish Audio"
            />
            <p className="text-xs text-[var(--ink-soft)]">
              <a href="https://fish.audio/app/api-keys/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Obtener clave
              </a> — {voice.fishModel === 's3-pro-free' ? 'modelo S3 Pro gratis' : 'S3 Pro usa saldo'}
            </p>
          </div>
        )}

        {gemini && (
          savedGeminiCount > 0 ? (
            <button type="button" onClick={onIntegrations} className="min-h-10 cursor-pointer text-left text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              {savedGeminiCount > 1
                ? `Gestionar ${savedGeminiCount} claves`
                : 'Gestionar clave'}
            </button>
          ) : (
            <MultiKeyField
              idPrefix="key-gemini-tts"
              label="API Key de Google AI Studio"
              keys={geminiApiKeys}
              onChange={onChangeGeminiApiKeys}
              placeholder="Clave de Gemini"
            />
          )
        )}

        <div className="flex items-center gap-3">
          {fish ? (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
              onClick={() => { stopTest(); setPickerOpen(true); }}
              className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)] px-4 text-left"
            >
              <AudioLines size={18} className="shrink-0 text-[var(--accent)]" />
              <span className="flex-1 truncate">{voice.fishVoiceName || voice.fishVoiceId || 'Elegir voz'}</span>
              <ChevronDown size={16} className="shrink-0" />
            </button>
          ) : gemini ? (
            <div className="flex flex-1 items-center justify-between gap-2">
              Voz de Gemini
              <Choice<string>
                label="Voz de Gemini"
                value={voice.geminiVoice}
                items={GEMINI_TTS_VOICES.map((value) => ({ value, label: value }))}
                change={(geminiVoice) => patch({ geminiVoice })}
              />
            </div>
          ) : (
            <LocalVoiceChoice value={voice.deviceVoiceUri} change={deviceVoiceUri => patch({ deviceVoiceUri })} />
          )}
          {renderTestBtn(active, 'Probar', !ready)}
        </div>

        {active !== 'device' && !statusMsg && (
          <p className="text-xs text-[var(--ink-soft)]">
            {fish ? 'Fish vía Worker' : 'Gemini directo'} — Prueba con «Diez segundos. Tres, dos, uno.»
          </p>
        )}
        {statusMsg && <p role="status" className="text-xs text-[var(--ink-soft)]">{statusMsg.text}</p>}

        {fish && (
          <SavedFishVoicesBar
            voices={voice.savedFishVoices ?? []}
            activeId={voice.fishVoiceId}
            onSelect={(savedVoice) => patch({ fishVoiceId: savedVoice.id, fishVoiceName: savedVoice.name })}
            onRemove={(id) => patch({ savedFishVoices: voice.savedFishVoices?.filter((v) => v.id !== id) })}
          />
        )}

        {fish && (
          <>
            <TrainingDisclosure label="Modelo e ID personalizado">
              <Choice<FishModel>
                label="Modelo de Fish Audio"
                value={voice.fishModel}
                items={[{ value: 's3-pro-free', label: 'S3 Pro Gratis' }, { value: 's3-pro', label: 'S3 Pro (saldo API)' }]}
                change={(fishModel) => patch({ fishModel })}
              />
              <label className="mt-3 block text-xs">
                ID de voz
                <input
                  type="text"
                  maxLength={120}
                  value={voice.fishVoiceId ?? ''}
                  onChange={(e) =>
                    patch({
                      fishVoiceId: e.target.value.match(/(?:^|\/)([a-f0-9]{32})(?:[/?#]|$)/i)?.[1] ?? e.target.value.trim(),
                      fishVoiceName: undefined,
                    })
                  }
                  className="mt-1 h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-base"
                />
              </label>
            </TrainingDisclosure>
            <MotionSheet open={pickerOpen} label="Elegir voz de Fish Audio" onClose={() => setPickerOpen(false)} size="lg">
              {pickerOpen && (
                <div className="p-4">
                  <FishVoicePicker
                    apiKey={voice.fishApiKey ?? ''}
                    model={voice.fishModel}
                    workerBase={workerBase}
                    selectedVoiceId={voice.fishVoiceId}
                    onSelect={(picked) => {
                      const withCurrent =
                        voice.fishVoiceId && voice.fishVoiceName
                          ? upsertSavedFishVoice(voice.savedFishVoices, {
                              id: voice.fishVoiceId,
                              name: voice.fishVoiceName,
                            })
                          : voice.savedFishVoices;
                      patch({
                        fishVoiceId: picked.id,
                        fishVoiceName: picked.title,
                        savedFishVoices: upsertSavedFishVoice(withCurrent, {
                          id: picked.id,
                          name: picked.title,
                        }),
                      });
                      setPickerOpen(false);
                    }}
                  />
                </div>
              )}
            </MotionSheet>
          </>
        )}
      </div>

      <label className="flex items-center gap-4">
        Velocidad
        <input
          type="range"
          min={0.85}
          max={1.25}
          step={0.05}
          value={voice.speed}
          onChange={(e) => patch({ speed: Number(e.target.value) })}
          className="h-10 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
        />
        <span className="w-12 text-right tabular-nums">{voice.speed.toFixed(2)}x</span>
      </label>
    </div>
  );
}
