import { Repeat2 } from 'lucide-react';
import { Chip } from '../../components/ui/Controls';
import { hover } from '../../lib/motion';
import { planLabel, planTiming } from './planDates';
import type { Plan } from './model';
import { all, paper } from './paper';
import { Mark } from './Tools';

export function PlansMobileList({
  list,
  draftId,
  editing,
  today,
  onSelect,
}: {
  list: readonly Plan[];
  draftId: string;
  editing: boolean;
  today: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav aria-label="Mis planes" className="flex flex-col gap-2.5 p-0.5 pb-6">
      {list.map((p) => (
        <Chip
          disabled={editing}
          key={p.id}
          whileHover={hover.paper}
          className="pl-paper pl-mini"
          style={paper(p)}
          aria-pressed={draftId === p.id}
          onClick={() => onSelect(p.id)}
        >
          <strong className="w-full truncate">{p.title}</strong>
          {planTiming(p) && (
            <small>
              {planTiming(p)?.repeat && <Repeat2 size={12} />}
              <span>{planLabel(p, today)}</span>
            </small>
          )}
          <span className="mt-0.5 flex flex-wrap gap-1.5">
            {all(p).map((t) => (
              <Mark key={t.id} art={t.art} />
            ))}
          </span>
        </Chip>
      ))}
    </nav>
  );
}
