import { PlanPile } from './PlanPile';
import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ensureHandwritingFont } from '../../styles/fonts';
import { useToday } from '../schedule/useToday';
import type { AlbumData, Page } from './Album';
import { Room } from './Room';
import { completedPlans, shortDay } from './history';
import { AlbumCover, JournalCover } from './BookCovers';
import { PaperHistory } from './Jar';

const month = new Intl.DateTimeFormat('es', { month: 'short' });

function DateMark({ day }: { day: string }) {
  return (
    <time className="collection-date" dateTime={day} aria-label={shortDay(day)}>
      <b>{Number(day.slice(8))}</b>
      {month.format(new Date(day + 'T12:00'))}
    </time>
  );
}

export default function Pages({
  data,
  page,
  open,
  planId,
}: {
  data: AlbumData;
  planId?: string;
  page: Page;
  open: (page: Page) => void;
}) {
  useEffect(() => ensureHandwritingFont(), []);
  const today = useToday();
  const [limit, setLimit] = useState(12);
  if (page === 'jar') return <PaperHistory tasks={data.tasks} />;
  if (page === 'plans' || page === 'stack') {
    const plans = completedPlans(data.plans);
    return plans.length ? (
      <PlanPile initialId={planId} plans={plans} visit={data.visit} stacked={page === 'stack'} />
    ) : (
      <div className="collection-empty">
        <AlbumCover />
        <p>Aquí se guardan los planes que terminas.</p>
        <button onClick={() => data.visit('plans')}>Ver mis planes</button>
      </div>
    );
  }
  const entries = [...data.entries].sort((a, b) => b.day.localeCompare(a.day));
  const earlier = entries.filter((e) => e.day < today);
  const memory =
    earlier.find((e) => e.day.slice(5) === today.slice(5)) ??
    (earlier.length ? earlier[Math.floor(Date.parse(today) / 86400000) % earlier.length] : undefined);
  if (page === 'journal')
    return (
      <>
        {!entries.length && (
          <div className="collection-empty">
            <JournalCover />
            <p>Aquí puedes volver a leer tus entradas.</p>
            <button onClick={() => data.visit('journal')}>Abrir el diario</button>
          </div>
        )}
        {entries.slice(0, limit).map((e, i) => (
          <div key={e.id}>
            {entries[i - 1]?.day.slice(0, 4) !== e.day.slice(0, 4) && (
              <h3 className="mb-3 mt-6 text-sm text-[var(--ink-soft)]">{e.day.slice(0, 4)}</h3>
            )}
            <button className="memory-row journal-memory" onClick={() => data.visit('journal', e.id)}>
              <DateMark day={e.day} />
              <span>{e.title || 'Sin título'}</span>
              <ArrowUpRight size={16} />
            </button>
          </div>
        ))}
        {entries.length > limit && (
          <button className="memory-row" onClick={() => setLimit(limit + 12)}>
            Ver más recuerdos
          </button>
        )}
      </>
    );
  return (
    <Room data={data} open={open}>
      {memory && (
        <button className="memory-row" onClick={() => data.visit('journal', memory.id)}>
          <DateMark day={memory.day} />
          <span>
            <small>{memory.day.slice(5) === today.slice(5) ? 'Tal día como hoy' : 'Para releer'}</small>
            {memory.title || 'Volver a leer'}
          </span>
          <ArrowUpRight size={17} />
        </button>
      )}
    </Room>
  );
}
