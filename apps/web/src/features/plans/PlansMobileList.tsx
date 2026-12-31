import { Repeat2 } from 'lucide-react';
import { Chip } from '../../components/ui/Controls';
import { hover } from '../../lib/motion';
import { getPlanAttention, planLabel, planTiming } from './planDates';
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
      {list.map((p) => {
        const steps = all(p);
        const next = steps.find(t => !t.art);
        const attention = getPlanAttention(p, today);
        return (
          <Chip
            disabled={editing}
            key={p.id}
            whileHover={hover.paper}
            data-finish={p.finish ?? 'matte'}
            className="pl-paper pl-mini"
            style={paper(p)}
            aria-pressed={draftId === p.id}
            onClick={() => onSelect(p.id)}
          >
            {p.finish && p.finish !== 'matte' && (
              <span aria-hidden className="pl-foil-layer">
                <span className="pl-foil" />
                <span className="pl-glare" />
              </span>
            )}
            <span className="flex w-full items-center gap-2">
              <strong className="min-w-0 flex-1 truncate">{p.title}</strong>
              {!!steps.length && <small>{steps.filter(t => t.art).length} de {steps.length}</small>}
            </span>
            {next && <span className="w-full truncate text-sm font-normal">{p.keepsake?.note || next.label}</span>}
            {planTiming(p) && (
              <small>
                {planTiming(p)?.repeat && <Repeat2 size={12} />}
                <span>
                  {attention?.kind === 'new-round' ? 'Nueva vuelta lista' : planLabel(p, today)}
                </span>
              </small>
            )}
            <span className="mt-0.5 flex flex-wrap gap-1.5">
              {steps.slice(0, 12).map((t) => (
                <Mark key={t.id} art={t.art} />
              ))}
              {steps.length > 12 && <small>+{steps.length - 12}</small>}
            </span>
          </Chip>
        );
      })}
    </nav>
  );
}
