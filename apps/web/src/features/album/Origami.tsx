import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { shortDay, capacity, jarGroups, papers } from './history';

const shapes = [
  {
    name: 'Mariposa',
    facets: [
      '50,51 5,12 12,48',
      '50,51 12,48 31,62',
      '50,51 16,69 39,88',
      '50,51 95,12 88,48',
      '50,51 88,48 69,62',
      '50,51 84,69 61,88',
      '45,44 55,44 50,78',
    ],
  },
  {
    name: 'Barquito',
    facets: [
      '4,57 96,57 72,83',
      '4,57 72,83 25,83',
      '50,12 50,57 13,57',
      '50,12 50,57 85,57',
      '4,57 50,70 25,83',
      '96,57 50,70 72,83',
    ],
  },
  {
    name: 'Zorro',
    facets: [
      '8,12 46,29 16,62',
      '92,12 54,29 84,62',
      '16,62 50,25 50,89',
      '84,62 50,25 50,89',
      '16,62 50,89 35,58',
      '84,62 50,89 65,58',
      '43,80 57,80 50,90',
    ],
  },
  {
    name: 'Grulla',
    facets: [
      '40,62 14,14 56,49',
      '48,56 86,6 66,65',
      '22,52 77,49 47,79',
      '22,52 47,79 10,70',
      '65,63 81,26 83,38',
      '81,26 83,38 98,42',
      '47,79 77,49 65,67',
    ],
  },
  {
    name: 'Tulipán',
    facets: [
      '47,52 51,53 55,95',
      '53,92 16,60 40,67',
      '53,92 83,51 65,64',
      '18,18 51,41 45,63',
      '82,18 33,57 65,62',
      '50,5 33,39 62,34',
      '18,18 65,62 34,57',
    ],
  },
];
type Papers = ReturnType<typeof papers>;
export function Origami({ index, play = false, delay = 0 }: { index: number; play?: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  const shape = shapes[index % shapes.length];
  const hue = (index * 107 + 20) % 360;
  return (
    <svg viewBox="0 0 100 100" className="origami" aria-label={shape.name} role="img">
      {shape.facets.map((points, i) => (
        <motion.polygon
          key={points}
          points={points}
          fill={'oklch(' + [80, 61, 74, 69, 88, 57, 35][i] + '% .15 ' + (hue + (i % 3) * 12) + ')'}
          initial={play && !reduce ? { opacity: 0, scale: 0.1, rotate: i % 2 ? -80 : 80 } : false}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          style={{ transformOrigin: '50% 50%' }}
          transition={{ type: 'spring', stiffness: 260, damping: 17, delay: delay + i * 0.045 }}
        />
      ))}
    </svg>
  );
}
export function Reveal({ index, group }: { index: number; group: Papers }) {
  const reduce = useReducedMotion();
  const [round, replay] = useState(0);
  return (
    <button key={round} className="folded" onClick={() => replay(round + 1)} aria-label="Volver a doblar">
      {!reduce &&
        Array.from({ length: capacity }, (_, i) => (
          <motion.i
            aria-hidden="true"
            key={i}
            style={{ backgroundColor: 'oklch(80% .13 ' + i * 36 + ')' }}
            initial={{ opacity: 0 }}
            animate={{
              x: Math.cos(i * 0.628) * 96,
              y: Math.sin(i * 0.628) * 75,
              rotate: 180 + i * 33,
              opacity: [0, 1, 0],
            }}
            transition={{ duration: 0.75, delay: round ? 0 : 0.69, ease: 'easeOut' }}
          />
        ))}
      <Origami play delay={round ? 0 : 0.65} index={index} />
      <strong>{shapes[index % shapes.length].name} de papel</strong>
      <small>
        Frasco {index + 1} del {shortDay(group[0].day)}
      </small>
    </button>
  );
}
export function Collection({
  items,
  titles,
  open,
}: {
  items: Papers;
  titles: string[];
  open: (page: 'stack' | 'jar') => void;
}) {
  const finished = jarGroups(items).filter((g) => g.length === capacity);
  return (
    <div className="keepsakes">
      {!!titles.length && (
        <button aria-label="Abrir pila de planes" onClick={() => open('stack')} className="mini-stack">
          {titles
            .slice(0, 4)
            .reverse()
            .map((title, i, arr) => (
              <span
                key={i}
                style={{
                  rotate: [0, -10, 8, -5][arr.length - i - 1] - 5 + 'deg',
                  backgroundColor: 'oklch(90% .08 ' + (65 + i * 82) + ')',
                }}
              >
                {i===arr.length-1 && <span className="mini-title">{title}</span>}
              </span>
            ))}
        </button>
      )}
      {!!finished.length && (
        <button aria-label="Figuras de papel" onClick={() => open('jar')} className="mini-figures">
          {finished.slice(-3).map((_, i, list) => (
            <Origami play key={i} index={finished.length - list.length + i} />
          ))}
        </button>
      )}
    </div>
  );
}
