import type { PointerEvent } from 'react';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (value: number) => void;
  onPointerDown?: () => void;
};

export function ScaleSlider({ label, min, max, step = 1, value, change, onPointerDown }: Props) {
  function update(raw: number) {
    const snapped = min + Math.round((raw - min) / step) * step;
    change(Math.max(min, Math.min(max, Number(snapped.toFixed(6)))));
  }
  function move(e: PointerEvent<HTMLSpanElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    update(min + (max - min) * (e.clientX - rect.left - 10) / Math.max(1, rect.width - 20));
  }
  const pct = ((value - min) / Math.max(1, max - min)) * 100;
  const isHue = max === 360 && min === 0;
  return (
    <span role="slider" data-no-swipe="true" tabIndex={0} aria-label={label} aria-valuenow={value}
      aria-valuemin={min} aria-valuemax={max}
      className="inline-flex h-11 w-full min-w-20 touch-none cursor-pointer items-center rounded-xl px-2.5 align-middle focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        onPointerDown?.();
        move(e);
      }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onKeyDown={e => {
        const targets: Record<string, number> = {
          Home: min, End: max, ArrowLeft: value - step, ArrowRight: value + step,
          ArrowUp: value + step, ArrowDown: value - step,
          PageUp: value + step * 10, PageDown: value - step * 10,
        };
        if (!Object.hasOwn(targets, e.key)) return;
        e.preventDefault();
        update(targets[e.key]);
      }}>
      <span className="relative h-2 w-full rounded-full bg-[var(--bg-inset)] ring-1 ring-[var(--line)]"
        style={isHue ? { background: 'linear-gradient(to right in oklch longer hue, oklch(72% .14 0), oklch(72% .14 360))' } : undefined}>
        {!isHue && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent)]"
            style={{ width: pct + '%' }}
          />
        )}
        <span
          className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-elevated)] shadow-sm"
          style={{
            left: pct + '%',
            backgroundColor: isHue ? `oklch(0.72 0.14 ${value})` : 'var(--accent)',
          }}
        />
      </span>
    </span>
  );
}
