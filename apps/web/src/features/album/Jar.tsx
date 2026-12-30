import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { Tasks } from '../plans/types';
import { Reveal, Origami } from './Origami';
import { papers, shortDay, capacity, jarGroups } from './history';

const colors = ['#db8d73', '#e8bc5b', '#9ebc92', '#98bacc', '#c0a8cc', '#f5d49e'];
export function Jar({ count, pick, drop = false }: { count: number; pick?: (index: number) => void; drop?: boolean }) {
  const reduced = useReducedMotion();
  const length = count ? ((count - 1) % capacity) + 1 : 0;
  return (
    <svg viewBox="0 0 150 165" aria-hidden="true" className="paper-jar">
      <ellipse cx="76" cy="151" rx="61" ry="7" fill="#735339" opacity=".13" />
      <g stroke="#786958" strokeWidth="2.5" strokeLinejoin="round">
        <path
          d="M34 20 L34 35 Q13 45 14 63 L16 130 Q17 150 36 150 L114 150 Q137 149 136 128 L136 63 Q136 45 116 35 L116 20Z"
          fill="#e8eee5"
          fillOpacity=".8"
        />
        <path d="M34 28H116 M34 33H116" fill="none" opacity=".45" />
      </g>
      {Array.from({ length }, (_, i) => {
        const index = length - i - 1;
        const x = [32, 61, 90, 118, 46, 76, 106, 34, 66, 98][i],
          y = [130, 133, 132, 129, 105, 107, 103, 78, 79, 75][i];
        const fall = !reduced && drop && !index;
        return (
          <motion.g
            key={fall ? 'drop' + count : i}
            initial={fall ? { x: 75, y: 5, rotate: 0 } : false}
            animate={{ x, y, rotate: (i * 71) % 360 }}
            transition={{ type: 'spring', stiffness: 210, damping: 15 }}
            onClick={() => pick?.(index)}
            style={{ cursor: pick ? 'pointer' : undefined }}
          >
            <motion.g
              initial={!reduced && drop && !index ? { scale: 0.15 } : false}
              animate={{ scale: 1.43 }}
              transition={{ type: 'spring', stiffness: 320, damping: 13 }}
            >
              <path
                d="M-11 -2L-6 -11L5 -12L12 -5L10 6L1 12L-9 8Z"
                fill={colors[i % 6]}
                stroke="#816551"
                strokeWidth=".9"
              />
              <path d="M-10 -2L-2 0L5 -11L6 -2L10 6L0 3L-8 8" fill="#fff" opacity=".33" />
              <path d="M-8 7L0 2L5 7L4 -3L11 -5" fill="none" stroke="#74513e" opacity=".4" />
            </motion.g>
          </motion.g>
        );
      })}
      <path
        d="M26 60L27 99M26 110L27 118M126 76L126 125"
        stroke="white"
        opacity=".68"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect x="26" y="12" width="98" height="13" rx="6" fill="#d4e1d8" stroke="#786958" strokeWidth="2.5" />
      <path d="M36 18H74" stroke="white" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}

export function PaperHistory({ tasks }: { tasks: Tasks }) {
  const groups = useMemo(() => jarGroups(papers(tasks.list)), [tasks.list]);
  const [chosen, turn] = useState<number>();
  const latest = Math.max(groups.length - 1, 0);
  const batch = Math.min(chosen ?? latest, latest);
  const group = groups[batch] ?? [];
  const full = group.length === capacity;
  const first = Math.max(0, Math.min(batch - 3, groups.length - 7));
  const shelf = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = shelf.current;
    const button = row?.children[batch - first];
    if (!row || !(button instanceof HTMLElement)) return;
    const center = () => {
      row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
    };
    center();
    const resize = new ResizeObserver(center);
    resize.observe(row);
    return () => resize.disconnect();
  }, [batch, first, groups.length]);
  const [selected, pick] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [draft, set] = useState('');
  const [added, setAdded] = useState<string>();
  const selectedRow = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (selected && selected !== added) selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [selected, added]);
  async function add() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    try {
      if (
        (await tasks.write({
          id,
          text: draft.trim(),
          done: true,
          bucket: 'today',
          createdAt: now,
          updatedAt: now,
          completedAt: now,
        })) === false
      )
        throw Error();
      set('');
      turn(undefined);
      setAdded(id + ':0');
      pick(id + ':0');
      setError(false);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="collection-jar">
        <div className="jar-stage">
          <button
            style={{ visibility: groups.length < 2 ? 'hidden' : undefined }}
            disabled={!batch}
            aria-label="Frasco anterior"
            onClick={() => {
              turn(batch - 1);
              setAdded(undefined);
              pick(undefined);
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <div key={batch}>
            {full ? (
              <div className="jar-finish" key={group[0].id}>
                <Reveal index={batch} group={group} celebrate={added === group[0].id} />
              </div>
            ) : (
              <>
                <Jar count={group.length} drop={!!added && added === group[0]?.id} pick={(i) => pick(group[i].id)} />
                <strong>
                  {group.length} de {capacity}
                </strong>
                <small>
                  {group.length === 9
                    ? 'Un papelito más y se revela la figura'
                    : 'Al llenarlo aparece una figura de papel'}
                </small>
              </>
            )}
          </div>
          <button
            style={{ visibility: groups.length < 2 ? 'hidden' : undefined }}
            disabled={batch === latest}
            aria-label="Frasco siguiente"
            onClick={() => {
              setAdded(undefined);
              turn(batch + 1);
              pick(undefined);
            }}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        {groups.length > 3 && (
          <div ref={shelf} className="fold-shelf">
            {groups.slice(first, first + 7).map((g, offset) => {
              const i = first + offset;
              return (
                <button
                  key={i}
                  aria-label={'Frasco ' + (i + 1)}
                  aria-pressed={i === batch}
                  onClick={() => {
                    setAdded(undefined);
                    turn(i);
                    pick(undefined);
                  }}
                >
                  {g.length === capacity ? <Origami index={i} /> : <Jar count={g.length} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="collection-papers">
        <form
          className="memory-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input
            disabled={saving}
            maxLength={280}
            placeholder="Algo que ya hice…"
            aria-label="Algo que ya hice"
            value={draft}
            onChange={(e) => set(e.target.value)}
          />
          <button aria-label="Guardar papelito" disabled={saving || !draft.trim()}>
            <CornerDownLeft size={17} />
          </button>
        </form>
        {error && <p role="alert">No se pudo guardar. Inténtalo otra vez.</p>}
        {group.map((row, i) => (
          <div key={row.id}>
            {group[i - 1]?.day !== row.day && <h3 className="paper-day">{shortDay(row.day)}</h3>}
            <button
              className="memory-row"
              ref={row.id === selected ? selectedRow : undefined}
              aria-expanded={row.id === selected}
              onClick={() => pick(row.id === selected ? undefined : row.id)}
            >
              <span>
                {row.text}
                {row.id === selected && row.note && <small>{row.note}</small>}
              </span>
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
