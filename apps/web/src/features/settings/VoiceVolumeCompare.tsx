import type { TtsProvider, VoiceSettings } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import type { useVoicePreview } from './useVoicePreview';

interface Props {
  voice: VoiceSettings;
  hasFish: boolean;
  hasGemini: boolean;
  preview: ReturnType<typeof useVoicePreview>;
  onChange: (next: VoiceSettings) => void;
}

const LABELS: Record<TtsProvider, string> = {
  gemini: 'Gemini',
  fish: 'Fish Audio',
  device: 'Voz local',
};

export function VoiceVolumeCompare({ voice, hasFish, hasGemini, preview, onChange }: Props) {
  const volumes = voice.providerVolumes ?? {};
  const providers: TtsProvider[] = [
    ...(hasGemini ? (['gemini'] as const) : []),
    ...(hasFish ? (['fish'] as const) : []),
    'device',
  ];
  const modified = providers.some((p) => Math.abs((volumes[p] ?? 1) - 1) > 0.01);

  const setVolume = (provider: TtsProvider, value: number) => {
    const next = { ...volumes, [provider]: Number(value.toFixed(2)) };
    onChange({ ...voice, providerVolumes: next });
  };

  return (
    <div className="space-y-3 pt-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[var(--ink-soft)]">
          Pulsa probar en cada fila para igualarlas de oído.
        </p>
        {modified && (
          <Button
            type="button"
            variant="quiet"
            className="min-h-8 shrink-0 px-2! text-xs"
            onClick={() => onChange({ ...voice, providerVolumes: undefined })}
          >
            Restablecer
          </Button>
        )}
      </div>

      <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {providers.map((provider) => {
          const max = provider === 'device' ? 200 : 150;
          const pct = Math.round((volumes[provider] ?? 1) * 100);
          return (
            <div key={provider} className="flex flex-wrap items-center gap-2 py-2.5 sm:flex-nowrap">
              <span className="w-20 shrink-0 text-[13px] font-medium text-[var(--ink)]">
                {LABELS[provider]}
              </span>
              <input
                type="range"
                min={20}
                max={max}
                step={5}
                aria-label={`Volumen de ${LABELS[provider]}`}
                value={pct}
                onChange={(e) => setVolume(provider, Number(e.target.value) / 100)}
                className="h-9 min-w-28 flex-1 cursor-pointer accent-[var(--accent)]"
              />
              <span className="w-11 shrink-0 text-right tabular-nums text-[var(--ink-soft)]">
                {pct}%
              </span>
              <div className="shrink-0">
                {preview.renderTestBtn(provider, 'Probar', false)}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--ink-soft)]">
        Si tu navegador limita la voz local al 100%, baja Gemini o Fish Audio para igualarlas.
      </p>
    </div>
  );
}
