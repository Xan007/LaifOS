import { memo, useMemo } from 'react';
import { createRng, r1 } from './treeMath';
import type { useTreePaint } from './TreeFinish';

interface SoilProps {
  level: number;
  seed: string;
  paint: ReturnType<typeof useTreePaint>;
}

interface MossPatch {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone: 0 | 1;
}

interface GrassBlade {
  d: string;
  tone: 0 | 1;
}

interface Wildflower {
  x: number;
  y: number;
  stem: string;
  r: number;
  bright: boolean;
}

interface Pebble {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

function buildSoilGeometry(seed: string) {
  const rng = createRng(`laifos-soil:${seed}`);
  const jitter = (amp: number) => (rng() - 0.5) * 2 * amp;

  const moss: MossPatch[] = [
    { cx: r1(154 + jitter(6)), cy: r1(246.5 + jitter(1.5)), rx: r1(16 + rng() * 6), ry: r1(3.6 + rng() * 1.4), tone: 0 },
    { cx: r1(206 + jitter(6)), cy: r1(246.5 + jitter(1.5)), rx: r1(17 + rng() * 6), ry: r1(3.8 + rng() * 1.4), tone: 1 },
    { cx: r1(122 + jitter(8)), cy: r1(249.5 + jitter(1.6)), rx: r1(14 + rng() * 5), ry: r1(3.1 + rng() * 1.1), tone: 1 },
    { cx: r1(238 + jitter(8)), cy: r1(249.2 + jitter(1.6)), rx: r1(15 + rng() * 5), ry: r1(3.2 + rng() * 1.2), tone: 0 },
    { cx: r1(180 + jitter(5)), cy: r1(248.2 + jitter(1.2)), rx: r1(13 + rng() * 4), ry: r1(2.8 + rng() * 0.9), tone: 0 },
  ];

  const anchors = [108, 134, 152, 207, 226, 250];
  const grass: GrassBlade[] = [];
  for (const baseX of anchors) {
    const cx = baseX + jitter(5);
    const cy = 247 + Math.abs(cx - 180) * 0.032 + jitter(1);
    for (let i = 0; i < 3; i += 1) {
      const lean = (i - 1) * 4.2 + jitter(1.8);
      const height = 6.5 + rng() * 5.2;
      const x0 = r1(cx + (i - 1) * 2.1);
      const y0 = r1(cy);
      const tipX = r1(x0 + lean);
      const tipY = r1(y0 - height);
      const ctrlX = r1(x0 + lean * 0.35);
      const ctrlY = r1(y0 - height * 0.65);
      grass.push({
        d: `M${x0} ${y0} Q${ctrlX} ${ctrlY} ${tipX} ${tipY} Q${r1(ctrlX + 1.1)} ${ctrlY} ${r1(x0 + 1.3)} ${y0}Z`,
        tone: (i % 2) as 0 | 1,
      });
    }
  }

  const flowerXs = [118, 146, 214, 242, 164];
  const flowers: Wildflower[] = flowerXs.map((bx, i) => {
    const x = r1(bx + jitter(6));
    const baseY = r1(247.5 + Math.abs(x - 180) * 0.03);
    const h = 6 + rng() * 4.5;
    const tipX = r1(x + jitter(2.5));
    const tipY = r1(baseY - h);
    return {
      x: tipX,
      y: tipY,
      stem: `M${x} ${baseY} Q${r1((x + tipX) / 2)} ${r1(baseY - h * 0.55)} ${tipX} ${tipY}`,
      r: r1(1.5 + rng() * 0.6),
      bright: i % 2 === 0,
    };
  });

  const pebbles: Pebble[] = [
    { cx: r1(139 + jitter(5)), cy: r1(250.5 + jitter(1.2)), rx: 4.8, ry: 2.5, rot: r1(jitter(10)) },
    { cx: r1(222 + jitter(5)), cy: r1(250.2 + jitter(1.2)), rx: 5.4, ry: 2.8, rot: r1(jitter(10)) },
    { cx: r1(166 + jitter(4)), cy: r1(251.4 + jitter(1)), rx: 3.6, ry: 2, rot: r1(jitter(10)) },
  ];

  const shootX = r1(234 + jitter(6));
  const shootY = r1(247.8 + jitter(1));

  return { moss, grass, flowers, pebbles, shootX, shootY };
}

export const LivingSoil = memo(function LivingSoil({ level, seed, paint }: SoilProps) {
  const clamped = Math.min(5, Math.max(0, Math.floor(level)));
  const geo = useMemo(() => buildSoilGeometry(seed), [seed]);
  if (clamped <= 0) return null;

  const dormant = paint.vitality === 'dormant';
  const [shade, body, sun] = paint.canopy;
  const mossDeep = `color-mix(in oklab, ${shade} 74%, ${paint.wood})`;
  const mossSoft = `color-mix(in oklab, ${body} 76%, ${paint.wood})`;
  const stone = `color-mix(in oklab, ${paint.wood} 56%, var(--ink-faint))`;
  const baseOpacity = dormant ? 0.42 : 0.72;

  return (
    <g aria-hidden="true" pointerEvents="none" data-soil-level={clamped}>
      {clamped >= 1 && (
        <g opacity={baseOpacity}>
          {geo.moss.slice(0, clamped >= 3 ? 5 : 3).map((m, i) => (
            <ellipse
              key={i}
              cx={m.cx}
              cy={m.cy}
              rx={m.rx}
              ry={m.ry}
              fill={m.tone === 0 ? mossDeep : mossSoft}
              opacity={m.tone === 0 ? 0.52 : 0.44}
            />
          ))}
        </g>
      )}

      {clamped >= 4 && (
        <g opacity={dormant ? 0.48 : 0.72}>
          {geo.pebbles.map((p, i) => (
            <ellipse
              key={i}
              cx={p.cx}
              cy={p.cy}
              rx={p.rx}
              ry={p.ry}
              transform={`rotate(${p.rot} ${p.cx} ${p.cy})`}
              fill={stone}
            />
          ))}
        </g>
      )}

      {clamped >= 2 && (
        <g opacity={dormant ? 0.45 : 0.78}>
          {geo.grass.slice(0, clamped >= 4 ? geo.grass.length : 12).map((g, i) => (
            <path key={i} d={g.d} fill={g.tone === 0 ? body : sun} opacity={g.tone === 0 ? 0.72 : 0.56} />
          ))}
        </g>
      )}

      {clamped >= 3 && !dormant && (
        <g>
          {geo.flowers.slice(0, clamped >= 5 ? 5 : 3).map((f, i) => (
            <g key={i}>
              <path d={f.stem} stroke={mossDeep} strokeWidth="0.7" fill="none" opacity="0.65" />
              <circle cx={f.x} cy={f.y} r={f.r} fill={f.bright ? paint.minimal : paint.blossom} opacity="0.9" />
            </g>
          ))}
        </g>
      )}

      {clamped >= 5 && (
        <g transform={`translate(${geo.shootX} ${geo.shootY})`} opacity={dormant ? 0.55 : 0.92}>
          <path d="M0 0 Q0.6 -6.5 0 -12" stroke={paint.wood} strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <path d="M0 -9 Q-6.5 -12.5 -4.2 -16.8 Q0.5 -14.5 0 -9Z" fill={paint.full} />
          <path d="M0 -10.5 Q5.5 -13.5 3.6 -17.2 Q-0.4 -14.8 0 -10.5Z" fill={paint.minimal} />
        </g>
      )}
    </g>
  );
});
