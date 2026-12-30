import { PlanPile } from './PlanPile';
import { useEffect } from 'react';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { ensureHandwritingFont } from '../../styles/fonts';
import { useToday } from '../schedule/useToday';
import type { AlbumData, Page } from './Album';
import { Room } from './Room';
import { completedPlans, shortDay } from './history';
import { PaperHistory } from './Jar';

export default function Pages({ data, page, open }: { data: AlbumData; page: Page; open: (page: Page) => void }) {
  useEffect(() => ensureHandwritingFont(), []);
  const today = useToday();
  const plans=completedPlans(data.plans);
  const entries = [...data.entries].sort((a, b) => b.day.localeCompare(a.day));
  const earlier = entries.filter((e) => e.day < today);
  const memory =
    earlier.find((e) => e.day.slice(5) === today.slice(5)) ??
    (earlier.length ? earlier[Math.floor(Date.parse(today) / 86400000) % earlier.length] : undefined);
  if (page === 'jar') return <PaperHistory tasks={data.tasks} />;

  if (page === 'journal')
    return (
      <>
        {!entries.length && (
          <button className="memory-row" onClick={() => data.visit('journal')}>
            Abrir el diario <ArrowUpRight size={16} />
          </button>
        )}
        {entries.map((e) => (
          <button className="memory-row" key={e.id} onClick={() => data.visit('journal', e.id)}>
            <span>{e.title || 'Sin título'}</span>
            <small>{shortDay(e.day)}</small>
          </button>
        ))}
      </>
    );
  if (page === 'room')
    return (
      <>
        <Room data={data} open={open} />
        {memory && (
          <button className="memory-row" onClick={() => data.visit('journal', memory.id)}>
            <BookOpen size={18} />
            <span>
              <small>{memory.day.slice(5) === today.slice(5) ? 'Tal día como hoy' : shortDay(memory.day)}</small>
              {memory.title || 'Volver a leer'}
            </span>
            <ArrowUpRight size={17} />
          </button>
        )}
      </>
    );
  if (!plans.length) return <p>Al terminar un plan se queda aquí.</p>;
  return <PlanPile plans={plans} visit={data.visit} stacked={page === 'stack'} />;
}
