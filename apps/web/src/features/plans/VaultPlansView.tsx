import { LoadSurface } from '../../components/ui/LoadSurface';
import type { Plan as CorePlan, PlanFill } from '@laifos/core';
import { useVault } from '../vault/VaultContext';
import { useVaultPlans } from '../vault/hooks/useVaultPlans';
import { PlansView } from '../shell/viewModules';
import type { Art, Plan } from './types';

function art(fill?: PlanFill): Art | undefined {
  return fill && { ink: fill.ink, drawing: fill.drawing, mask: fill.mask, gif: fill.gif?.ref };
}

function fill(value?: Art): PlanFill | undefined {
  if (!value) return;
  const { gif, ...rest } = value;
  return {
    ...rest,
    gif: gif ? { source: gif.startsWith('data:') ? 'local' : 'klipy', ref: gif } : undefined,
  };
}

function fromVault(p: CorePlan): Plan {
  return {
    id: p.id,
    title: p.title,
    hue: p.colorHue,
    tint: p.colorTint ?? 20,
    followTheme: p.followTheme,
    timing: p.timing,
    completions: p.completions,
    counted: p.counted,
    daily: p.cadence === 'daily',
    paintFirst: p.tapBehavior === 'open-canvas',
    stamp: p.defaultFill?.drawing,
    favorite: p.defaultFill?.gif?.ref,
    ink: p.defaultFill?.ink ?? 'var(--accent)',
    stages: p.stages.map((s) => ({
      ...s,
      steps: s.steps.map((t) => ({
        id: t.id,
        label: t.text,
        when: t.when,
        art: art(t.fill) ?? (t.done ? { ink: p.defaultFill?.ink ?? 'var(--accent)' } : undefined),
        substeps: t.substeps?.map((a) => ({ id: a.id, label: a.text, done: a.done, art: art(a.fill) })),
      })),
    })),
  };
}

function toVault(p: Plan, previous?: CorePlan): CorePlan {
  const now = new Date().toISOString();
  return {
    ...previous,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    id: p.id,
    title: p.title,
    colorHue: p.hue,
    colorTint: p.tint,
    followTheme: p.followTheme,
    timing: p.timing,
    completions: p.completions,
    counted: p.counted,
    cadence: p.daily ? 'daily' : 'once',
    tapBehavior: p.paintFirst ? 'open-canvas' : 'quick-fill',
    defaultFill: fill({ ink: p.ink, drawing: p.stamp, gif: p.favorite }),
    stages: p.stages.map((s) => ({
      id: s.id,
      title: s.title.trim() || 'Pasos',
      steps: s.steps.map((t) => ({
        id: t.id,
        text: t.label,
        when: t.when,
        done: !!t.art,
        fill: fill(t.art),
        substeps: t.substeps?.map((a) => ({ id: a.id, text: a.label, done: a.done, fill: fill(a.art) })),
      })),
    })),
  };
}

export function VaultPlansView({
  subView,
  onSubViewChange,
  selectedPlanId,
  onSelectPlan,
  createRequestKey,
  vaultPlans,
}: {
  subView?: 'plans' | 'pending' | 'shopping';
  onSubViewChange?: (next: 'plans' | 'pending' | 'shopping') => void;
  selectedPlanId?: string;
  onSelectPlan?: (id: string) => void;
  createRequestKey?: number;
  vaultPlans?: ReturnType<typeof useVaultPlans>;
} = {}) {
  const session = useVault();
  const fallbackVault = useVaultPlans(!vaultPlans);
  const vault = vaultPlans ?? fallbackVault;
  return (
    <LoadSurface kind="plans" loading={vault.loading} failed={vault.loadFailed}>
      {vault.error && (
        <p role="alert" className="py-2 text-sm">
          {vault.error}
        </p>
      )}
      <PlansView
        vault={session}
        subView={subView}
        onSubViewChange={onSubViewChange}
        selectedPlanId={selectedPlanId}
        onSelectPlan={onSelectPlan}
        createRequestKey={createRequestKey}
        list={vault.plans.map(fromVault)}
        save={(p) =>
          vault.savePlan(
            toVault(
              p,
              vault.plans.find((a) => a.id === p.id),
            ),
          )
        }
        remove={vault.deletePlan}
        tasks={{ list: vault.todos, write: vault.writeTodo }}
      />
    </LoadSurface>
  );
}
