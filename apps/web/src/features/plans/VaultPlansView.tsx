import { loadingMotion } from '../../lib/motion';
import { useMemo } from 'react';
import { LoadSurface } from '../../components/ui/LoadSurface';
import type { Plan as CorePlan } from '@laifos/core';
import { useVault } from '../vault/VaultContext';
import { useVaultPlans } from '../vault/hooks/useVaultPlans';
import { PlansView } from '../shell/viewModules';
import type { Plan } from './types';

import { art, fill, storedStages } from './artwork';

export function fromVault(p: CorePlan): Plan {
  return {
    id: p.id,
    title: p.title,
    keepsake: p.keepsake,
    hue: p.colorHue,
    tint: p.colorTint ?? 20,
    followTheme: p.followTheme,
    finish: p.finish,
    finishOpacity: p.finishOpacity,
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
    keepsake: p.keepsake,
    colorHue: p.hue,
    colorTint: p.tint,
    followTheme: p.followTheme,
    finish: p.finish,
    finishOpacity: p.finishOpacity,
    timing: p.timing,
    completions: p.completions,
    counted: p.counted,
    cadence: p.daily ? 'daily' : 'once',
    tapBehavior: p.paintFirst ? 'open-canvas' : 'quick-fill',
    defaultFill: fill({ ink: p.ink, drawing: p.stamp, gif: p.favorite }),
    stages: storedStages(p.stages),
  };
}

export function VaultPlansView({
  subView,
  onSubViewChange,
  selectedPlanId,
  onSelectPlan,
  createRequestKey,
  vaultPlans,
  courses,
}: {
  subView?: 'plans' | 'pending' | 'shopping';
  onSubViewChange?: (next: 'plans' | 'pending' | 'shopping') => void;
  selectedPlanId?: string;
  onSelectPlan?: (id: string | undefined) => void;
  createRequestKey?: number;
  vaultPlans?: ReturnType<typeof useVaultPlans>;
  courses?: readonly string[];
} = {}) {
  const session = useVault();
  const fallbackVault = useVaultPlans(!vaultPlans);
  const vault = vaultPlans ?? fallbackVault;
  const plans = useMemo(() => vault.plans.map(fromVault), [vault.plans]);
  return (
    <LoadSurface kind={subView ?? 'plans'} defer showDelayMs={loadingMotion.delayMs} loading={vault.loading} failed={vault.loadFailed}>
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
        list={plans}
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
        courses={courses}
      />
    </LoadSurface>
  );
}
