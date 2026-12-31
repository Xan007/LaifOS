import { Paintbrush } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import type { usePlans } from './hooks/usePlans';
import { type PaintTarget, type Step } from './model';
import { StepSquare } from './StepSquare';

export function Substeps({ t, state }: { t: Step; state: ReturnType<typeof usePlans> }) {
  const { plan, paint } = state;
  return t.substeps?.map((a) => {
    const art = a.art ?? (a.done ? { ink: plan.ink } : undefined);
    const target: PaintTarget = { id: a.id, label: a.label, art, parentStepId: t.id };
    return (
      <div key={a.id} className="pl-row pl-sub-row" data-filled={Boolean(art)}>
        <StepSquare step={target} state={state} />
        <span className="pl-sub-label">{a.label}</span>
        <IconButton
          className="pl-brush"
          title="Pintar o poner un GIF"
          aria-label={'Pintar o poner un GIF en ' + a.label}
          onClick={() => paint(target)}
        >
          <Paintbrush size={14} />
        </IconButton>
      </div>
    );
  });
}
