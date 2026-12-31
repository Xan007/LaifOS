import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { GroveBackdrop } from '../src/features/habits/GroveBackdrop';
import { LivingSoil } from '../src/features/habits/LivingSoil';
import { LeafArt } from '../src/features/habits/BotanicalArt';
import { useTreePaint } from '../src/features/habits/TreeFinish';
import { INITIAL_HABITS } from '../src/features/habits/mocks/habits';
import { blade, species, LEAF_PALETTES, type Species } from '../src/features/habits/species';
import { buildTreeSkeleton, resolveLeafPlacements } from '../src/features/habits/treeGeometry';
import { canopyTones } from '../src/features/habits/canopyTones';
import {
  color,
  currentGenerationLeaves,
  growthFor,
  leafTone,
  partitionLeavesByGeneration,
  type TreeVitality,
} from '../src/features/habits/leaves';

function Sample({ kind, count, season, full, minimal }: {
  kind: Species; count: number; season: TreeVitality; full: number; minimal: number;
}) {
  const paint = useTreePaint({ ...INITIAL_HABITS[0], species: kind, fullLeafHue: full, minimalLeafHue: minimal }, season, count);
  const tree = buildTreeSkeleton('sample', count, false, kind);
  const [leaf] = resolveLeafPlacements([{ date: '2026-01-01', type: 'full' }], undefined, tree);
  return <svg>
    <LeafArt paint={paint} leaf={{ ...leaf, latest: true }}/>
    <LeafArt paint={paint} leaf={{ ...leaf, type: 'minimal' }}/>
    <LeafArt paint={paint} leaf={{ ...leaf, type: 'minimal', matured: true }}/>
  </svg>;
}

it.each(Object.keys(species) as Species[])('keeps %s foliage free of badges and outlines', kind => {
  for (const count of [1, 3, 8, 12, 19, 25, 40, 60, 100]) {
    for (const season of ['vibrant', 'autumn', 'dormant'] as const) {
      for (const palette of LEAF_PALETTES) {
        const svg = renderToStaticMarkup(<Sample kind={kind} count={count} season={season} {...palette}/>);
        expect(svg).not.toMatch(/stroke=|<circle|<filter|NaN|undefined/);
        const leaves = [...svg.matchAll(/fill="([^"]+)" class="tree-leaf-shape"/g)].map(match => match[1]);
        expect(leaves).toHaveLength(3);
        if (season === 'vibrant') {
          expect(leaves).toEqual([
            leafTone(palette.full), leafTone(palette.minimal, true), leafTone(palette.minimal, true),
          ]);
        } else {
          for (const fill of leaves) {
            expect(fill).toContain('color-mix(');
          }
        }
      }
    }
  }
});

it('shares species defaults and respects explicit hue zero', () => {
  const cherry = { ...INITIAL_HABITS[0], species: 'cherry' as const, fullLeafHue: undefined, minimalLeafHue: undefined };
  expect(color(cherry, 'full')).toEqual(leafTone(355));
  expect(color(cherry, 'minimal')).toEqual(leafTone(45, true));
  expect(color({ ...cherry, fullLeafHue: 0 }, 'full')).toEqual(leafTone(0));
});

it('keeps a distinct blade for each species with natural variation', () => {
  const kinds = Object.keys(species) as Species[];
  expect(new Set(kinds.map(kind => blade(kind, 0))).size).toBe(kinds.length);
  for (const kind of kinds) expect(blade(kind, 0)).not.toEqual(blade(kind, 2));
});

it('distributes repeating full/minimal patterns across both sides while keeping manual slots', () => {
  const tree = buildTreeSkeleton('balance-test', 36, false, 'olive');
  const alternating = Array.from({ length: 24 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 0, 1 + i)).toDateString(),
    type: (i % 2 === 0 ? 'full' : 'minimal') as 'full' | 'minimal',
  }));
  const pinnedDate = alternating[4].date;
  const placed = resolveLeafPlacements(alternating, { [pinnedDate]: 'fr1' }, tree);

  expect(placed.find((l) => l.date === pinnedDate)?.slot.id).toBe('fr1');

  for (const kind of ['full', 'minimal'] as const) {
    const group = placed.filter((l) => l.type === kind);
    expect(group.some((l) => l.slot.x < 175)).toBe(true);
    expect(group.some((l) => l.slot.x > 185)).toBe(true);
  }
});

it('keeps olive twigs inside the upper canopy without drooping below the crown', () => {
  for (const count of [12, 24, 40]) {
    const tree = buildTreeSkeleton('olive-shape', count, false, 'olive');
    const twigs = tree.branches.filter((b) => b.depth === 2);
    expect(twigs.length).toBeGreaterThan(0);
    for (const twig of twigs) {
      expect(twig.tipY).toBeLessThanOrEqual(162);
    }
  }
});

it('anchors vibrant canopy tones to the selected hue and shifts smoothly when drying', () => {
  for (const kind of Object.keys(species) as Species[]) {
    const vibrant = canopyTones(kind, 305, 'vibrant');
    const autumn = canopyTones(kind, 305, 'autumn');
    const dormant = canopyTones(kind, 305, 'dormant');
    expect(vibrant).toHaveLength(4);
    expect(autumn).toHaveLength(4);
    expect(dormant).toHaveLength(4);
    expect(vibrant[1]).toContain(' 305)');
    expect(autumn[1]).not.toEqual(vibrant[1]);
    expect(dormant[1]).toContain(' 78)');
  }
});

it('partitions leaves cleanly by generation while preserving history and elevating soil richness', () => {
  const base = INITIAL_HABITS[0];
  const allDates = Object.keys(base.log).sort((a, b) => Date.parse(a) - Date.parse(b));
  const cutoffDate = new Date(allDates[29]);
  const completedDate = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, '0')}-${String(cutoffDate.getDate()).padStart(2, '0')}`;
  const multigenerational = {
    ...base,
    species: 'cherry' as const,
    fullLeafHue: 355,
    minimalLeafHue: 45,
    generations: [
      {
        id: 'g1',
        species: 'oak' as const,
        fullLeafHue: 148,
        minimalLeafHue: 86,
        completedDate,
        completedAt: '2026-12-20T00:00:00Z',
        leafCount: 30,
        fullCount: 22,
        minimalCount: 8,
        note: 'Primer ciclo',
      },
    ],
  };

  const { current, archived } = partitionLeavesByGeneration(multigenerational);
  expect(archived).toHaveLength(1);
  expect(archived[0].leaves).toHaveLength(30);
  expect(current).toHaveLength(allDates.length - 30);
  expect(currentGenerationLeaves(multigenerational)).toHaveLength(allDates.length - 30);

  const g = growthFor(multigenerational);
  expect(g.generationNumber).toBe(2);
  expect(g.soilLevel).toBeGreaterThanOrEqual(2);
  expect(g.canRebirth).toBe(false);
});

it('renders grove backdrop and living soil cleanly across levels without NaN', () => {
  function SoilAndGrove() {
    const paint = useTreePaint(INITIAL_HABITS[0], 'vibrant', 36);
    return (
      <svg>
        <GroveBackdrop
          generations={[
            {
              id: 'g1',
              species: 'oak',
              fullLeafHue: 148,
              minimalLeafHue: 86,
              completedDate: '2026-11-30',
              completedAt: '2026-12-01T00:00:00Z',
              leafCount: 32,
              fullCount: 24,
              minimalCount: 8,
            },
            {
              id: 'g2',
              species: 'cypress',
              fullLeafHue: 305,
              minimalLeafHue: 255,
              completedDate: '2026-12-25',
              completedAt: '2026-12-26T00:00:00Z',
              leafCount: 34,
              fullCount: 26,
              minimalCount: 8,
            },
          ]}
          vitality="vibrant"
          reduce={true}
        />
        <LivingSoil level={5} seed="test-soil" paint={paint} />
      </svg>
    );
  }
  const svg = renderToStaticMarkup(<SoilAndGrove />);
  expect(svg).toContain('data-grove-count="2"');
  expect(svg).toContain('data-soil-level="5"');
  expect(svg).not.toMatch(/NaN|undefined/);
});
