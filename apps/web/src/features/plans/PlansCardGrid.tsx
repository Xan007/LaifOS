import { useCardTilt } from './hooks/useCardTilt';
import { Check, Repeat2 } from 'lucide-react';
import { getPlanAttention, planLabel, planTiming } from './planDates';
import type { Plan } from './model';
import { all, paper } from './paper';
import { MarkPreview } from './Tools';

function GridPlanCard({
  plan: p,
  editing,
  today,
  onSelect,
}: {
  plan: Plan;
  editing: boolean;
  today: string;
  onSelect: (id: string) => void;
}) {
  const tilt = useCardTilt();
  const steps = all(p);
  const done = steps.filter((t) => t.art).length;
  const next = steps.find((t) => !t.art);
  const attention = getPlanAttention(p, today);
  const finish = p.finish ?? 'matte';
  const hasFoil = finish !== 'matte';
  const schedule = planTiming(p);
  const completed = steps.length > 0 && !next && attention?.kind !== 'new-round';

  return (
    <div className="pl-grid-slot" {...(!editing && tilt)}>
      <div className="pl-grid-surface h-full">
        <button
          type="button"
          disabled={editing}
          data-finish={finish}
          data-completed={completed ? 'true' : undefined}
          onClick={() => onSelect(p.id)}
          style={paper(p)}
          className="pl-paper pl-mini pl-grid-card h-full"
        >
          {hasFoil && (
            <span aria-hidden="true" className="pl-foil-layer">
              <span className="pl-foil" />
              <span className="pl-glare" />
            </span>
          )}
          <span className="relative z-10 flex w-full items-center justify-between gap-3">
            <strong className="min-w-0 flex-1 truncate">{p.title}</strong>
            {steps.length > 0 && (
              <span className="pl-grid-progress shrink-0">
                {completed && <Check size={11} aria-hidden="true" />}
                {done}/{steps.length}
              </span>
            )}
          </span>

          {next ? (
            <span className="relative z-10 w-full truncate text-sm font-normal opacity-90">
              {p.keepsake?.note || next.label}
            </span>
          ) : (
            steps.length > 0 && (
              <span className="relative z-10 w-full truncate text-xs font-medium opacity-80">
                {attention?.kind === 'new-round' ? 'Nueva vuelta lista' : 'Plan completo'}
              </span>
            )
          )}

          {schedule && (
            <small className="relative z-10">
              {schedule.repeat && <Repeat2 size={12} />}
              <span>
                {attention?.kind === 'new-round' ? 'Nueva vuelta lista' : planLabel(p, today)}
              </span>
            </small>
          )}

          {steps.length > 0 && (
            <span className="relative z-10 mt-auto flex flex-wrap gap-2 pt-2">
              {steps.slice(0, 10).map((t) => (
                <MarkPreview key={t.id} art={t.art} />
              ))}
              {steps.length > 10 && <small>+{steps.length - 10}</small>}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

export function PlansCardGrid({
  list,
  editing,
  today,
  onSelect,
  onNewPlan,
}: {
  list: readonly Plan[];
  draftId?: string;
  editing: boolean;
  today: string;
  onSelect: (id: string) => void;
  onNewPlan: () => void;
}) {

  if (!list.length) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <button
          type="button"
          className="pl-paper pl-mini pl-grid-card w-full"
          style={paper({ hue: 45, tint: 55, followTheme: true })}
          onClick={onNewPlan}
        >
          <strong>+ Escribe tu primer plan</strong>
        </button>
      </div>
    );
  }

  return (
    <nav
      aria-label="Mis planes"
      className="pl-card-grid mx-auto grid w-full max-w-4xl grid-cols-1 gap-3 pb-6 sm:grid-cols-2 xl:grid-cols-3"
    >
      {list.map((p) => (
        <GridPlanCard
          key={p.id}
          plan={p}
          editing={editing}
          today={today}
          onSelect={onSelect}
        />
      ))}

    </nav>
  );
}
