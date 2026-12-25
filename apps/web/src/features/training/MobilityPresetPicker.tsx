import { MOBILITY_PRESETS, type MobilityPresetId } from '@laifos/core';

export function MobilityPresetPicker({
  onPick,
}: {
  onPick: (presetId: MobilityPresetId) => void;
}) {
  return (
    <details className="tr-disclosure">
      <summary className="cursor-pointer text-xs font-medium text-[var(--accent)] hover:underline">
        Usar rutina de movilidad base
      </summary>
      <div className="mt-2.5 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {MOBILITY_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onPick(preset.id)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-inset)]"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--ink)]">{preset.name}</p>
              <p className="truncate text-xs text-[var(--ink-faint)]">{preset.summaryEs}</p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-[var(--ink-soft)]">
              {preset.approxMinutes} min
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}
