import { canopyTones } from './canopyTones';
import { memo, useId, useMemo } from 'react';
import { LeafGlyph } from './LeafGlyph';
import { Crown } from './Crown';
import { buildTreeSkeleton } from './treeGeometry';
import { motion } from 'motion/react';
import { Chip } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { leafTone, type TreeVitality } from './leaves';
import { defaultPaletteFor, leafHues, LEAF_PALETTES, species, speciesFor, type Species } from './species';
import type { Habit } from './types';

function wood(kind: Species, vitality: TreeVitality = 'vibrant') {
  const hue = 46 + species[kind].hue * .16;
  const lightness = vitality === 'dormant' ? 'calc(var(--tree-bark-l) + .08)' : vitality === 'autumn' ? 'calc(var(--tree-bark-l) + .03)' : 'var(--tree-bark-l)';
  const chroma = vitality === 'dormant' ? '.036' : vitality === 'autumn' ? '.072' : '.087';
  return 'oklch(' + lightness + ' ' + chroma + ' ' + hue + ')';
}

function dryLeaf(base: string, vitality: TreeVitality) {
  if (vitality === 'autumn') return `color-mix(in oklab, ${base} 52%, oklch(0.69 0.115 74))`;
  if (vitality === 'dormant') return `color-mix(in oklab, ${base} 22%, oklch(0.61 0.036 78))`;
  return base;
}

export function useTreePaint(habit: Pick<Habit, 'id' | 'species' | 'fullLeafHue' | 'minimalLeafHue'>, vitality: TreeVitality = 'vibrant', count = 0) {
  const id = useId();
  const kind = speciesFor(habit);
  const [fullHue, minimalHue] = leafHues(habit, kind);
  const freshFull = leafTone(fullHue);
  const full = dryLeaf(freshFull, vitality);
  const minimal = dryLeaf(leafTone(minimalHue, true), vitality);
  const blossomHue = kind === 'cherry' ? fullHue : minimalHue;
  const blossomBase = `oklch(var(--tree-blossom-l, 0.9) var(--tree-blossom-c, 0.075) ${blossomHue})`;
  return {
    kind,
    sprout: count < 3,
    limb: 'url(#' + id + (count < 3 ? '' : 'limb') + ')',
    vitality,
    id, wood: wood(kind, vitality),
    bark: 'url(#' + id + ')',
    full,
    minimal,
    canopy: canopyTones(kind, fullHue, vitality),
    density: Math.max(.86, 1 - Math.max(0, count - 15) * .005),
    auraColor: vitality === 'autumn' ? 'oklch(0.70 0.11 74)' : freshFull,
    blossom:
      vitality === 'autumn'
        ? `color-mix(in oklab, ${blossomBase} 60%, var(--bg-canvas))`
        : `color-mix(in oklab, ${blossomBase} 86%, var(--bg-canvas))`,
    fruit: `oklch(var(--tree-fruit-l, 0.62) var(--tree-fruit-c, 0.12) ${kind === 'cherry' ? 18 : 38})`,
  };
}

const SpeciesPreview = memo(function SpeciesPreview({ kind, hue }: { kind: Species; hue: number }) {
  const count = 40;
  const skeleton = useMemo(() => buildTreeSkeleton('preview', count, false, kind), [kind]);
  const paint = useTreePaint({ id: 'preview', species: kind, fullLeafHue: hue }, 'vibrant', count);
  return <svg viewBox="16 0 328 258" data-paused="true" className="relative z-10 mx-auto mb-1.5 h-12 w-full" aria-hidden="true">
    <Crown paint={paint} skeleton={skeleton} count={count} miniature/>
    <path d={skeleton.trunk.path} fill={paint.limb}/>
  </svg>;
});

export function SpeciesPicker({
  value,
  change,
  hue,
}: {
  value: Species;
  change: (kind: Species) => void;
  hue?: number;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-[var(--ink-soft)]">Especie</legend>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {(Object.keys(species) as Species[]).map((kind) => {
          const active = kind === value;
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={active}
              onClick={() => change(kind)}
              className="relative rounded-2xl px-1 py-2 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)]/60 aria-pressed:font-medium aria-pressed:text-[var(--ink)]"
            >
              {active && (
                <motion.span
                  layoutId="species-picker-active"
                  transition={SPRING_TACTILE}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)]"
                />
              )}
              <SpeciesPreview kind={kind} hue={hue ?? defaultPaletteFor(kind)[0]}/>
              <span className="relative z-10">{species[kind].name}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function LeafPalettePicker({
  kind,
  fullHue,
  minimalHue,
  onChange,
}: {
  kind: Species;
  fullHue: number;
  minimalHue: number;
  onChange: (full: number, minimal: number) => void;
}) {
  const matched = LEAF_PALETTES.find((p) => p.full === fullHue && p.minimal === minimalHue);
  return (
    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <legend className="font-medium text-[var(--ink-soft)]">Color de hojas</legend>
        {matched && <span className="text-[var(--ink-soft)]">{matched.name}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {LEAF_PALETTES.map((palette) => {
          const active = palette.full === fullHue && palette.minimal === minimalHue;
          return (
            <Chip
              key={palette.name}
              type="button"
              aria-pressed={active}
              aria-label={palette.name}
              onClick={() => onChange(palette.full, palette.minimal)}
              className="relative grid size-11 place-items-center rounded-full transition-colors hover:bg-[var(--bg-inset)]/60"
            >
              {active && (
                <motion.span
                  layoutId="palette-picker-active"
                  transition={SPRING_TACTILE}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-[var(--bg-inset)] ring-1 ring-[var(--line)]"
                />
              )}
              <span className="relative z-10 flex items-center" aria-hidden="true">
                <span
                  className="size-4.5 rounded-full"
                  style={{ backgroundColor: leafTone(palette.full, false) }}
                />
                <span
                  className="-ml-1.5 size-3.5 rounded-full ring-2 ring-[var(--bg-elevated)]"
                  style={{ backgroundColor: leafTone(palette.minimal, true) }}
                />
              </span>
            </Chip>
          );
        })}
      </div>
      <div className="flex items-center gap-4 text-[11px] text-[var(--ink-soft)]">
        <span className="inline-flex items-center gap-1.5">
          <LeafGlyph kind={kind} color={leafTone(fullHue, false)} />
          Completa
        </span>
        <span className="inline-flex items-center gap-1.5">
          <LeafGlyph kind={kind} color={leafTone(minimalHue, true)} minimal />
          Mínima
        </span>
      </div>
    </fieldset>
  );
}
