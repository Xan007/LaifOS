import {
  Check,
  CircleDashed,
  Droplet,
  GripHorizontal,
  Hash,
  Hourglass,
  SlidersHorizontal,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { StageVisual } from '@laifos/core';
import { Chip, IconButton, SegmentedControl } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { STAGE_TONES, STAGE_VISUAL_OPTIONS } from './StageVisuals';
import { stageToneColor } from './stageProgress';

const VISUAL_ICONS: Record<StageVisual, typeof SlidersHorizontal> = {
  bar: SlidersHorizontal,
  ring: CircleDashed,
  orb: Droplet,
  dots: GripHorizontal,
  hourglass: Hourglass,
  flip: Hash,
};

export function StageAppearance({ visual, setVisual, colorHue, setColorHue }: {
  visual: StageVisual;
  setVisual: (value: StageVisual) => void;
  colorHue?: number;
  setColorHue: (value?: number) => void;
}) {
  return (
    <details>
      <summary className="cursor-pointer rounded-lg py-2 text-sm font-medium">Estilo y color</summary>
      <div className="grid gap-3">
        <div className="grid gap-2">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Estilo</span>
          <SegmentedControl
            aria-label="Estilo visual"
            className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-inset)] p-1"
          >
            {STAGE_VISUAL_OPTIONS.map((option) => {
              const Icon = VISUAL_ICONS[option.id];
              const active = visual === option.id;
              return (
                <Chip
                  key={option.id}
                  aria-pressed={active}
                  className={`relative inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium transition-colors ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
                  }`}
                  onClick={() => {
                    if (!active) triggerHaptic('selection');
                    setVisual(option.id);
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="stage-visual-pill"
                      transition={SPRING_TACTILE}
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--bg-elevated)] shadow-[0_1px_2px_oklch(0_0_0/0.08)]"
                    />
                  )}
                  <Icon size={14} className={`relative z-10 ${active ? 'text-[var(--accent)]' : ''}`} />
                  <span className="relative z-10">{option.label}</span>
                </Chip>
              );
            })}
          </SegmentedControl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Color</span>
          <div role="group" aria-label="Color" className="flex flex-wrap items-center gap-1.5">
            {STAGE_TONES.map((tone) => {
              const selected = colorHue === tone.hue;
              const swatch = stageToneColor(tone.hue);
              return (
                <IconButton
                  key={tone.name}
                  variant="compact"
                  aria-label={tone.name}
                  title={tone.name}
                  aria-pressed={selected}
                  className="!min-h-8 !min-w-8"
                  onClick={() => setColorHue(tone.hue)}
                >
                  <span
                    className="grid size-5 place-items-center rounded-full"
                    style={{
                      background: swatch,
                      outline: selected ? '2px solid var(--ink)' : undefined,
                      outlineOffset: selected ? 2 : undefined,
                    }}
                  >
                    {selected && <Check size={11} className="text-[var(--accent-ink)]" />}
                  </span>
                </IconButton>
              );
            })}
          </div>
        </div>
      </div>
    </details>
  );
}
