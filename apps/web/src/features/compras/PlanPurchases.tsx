import { useMemo, useState } from 'react';
import { computeShoppingSummary, findPrice, getEffectivePrice, inferShoppingAisle, shoppingItemSchema } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import type { Plan } from '../plans/types';
import { useCurrency } from './currency';
import type { Controls } from './types';

export type PurchaseLinks = { plans?: Plan[]; openPlan?: (id: string) => void };

export function PlanPurchases({ plans, openPlan, data, save, prefs }: Controls & PurchaseLinks) {
  const { list, book } = data;
  const [busy, setBusy] = useState(false);
  const { money } = useCurrency();
  const remaining = useMemo(() => list.budgetCop == null ? undefined :
    list.budgetCop - computeShoppingSummary(list.items, list.budgetCop).estimatedTotalCop, [list]);
  const rows = useMemo(() => {
    const result = [];
    const names = new Set(list.items.map(item => item.name.toLowerCase()));
    const purchased = new Set(list.history?.flatMap(trip => trip.items.filter(item => item.planId)
      .map(item => JSON.stringify([item.planId, item.name.toLowerCase()]))));
    const sources = new Map(plans?.map(plan => [plan.id, plan]));
    for (const item of list.items) {
      const plan = item.planId && sources.get(item.planId);
      if (plan) result.push({ plan, item, linked: true });
    }
    for (const plan of plans ?? []) {
      const labels = plan.stages.flatMap(stage => stage.steps.flatMap(step =>
        step.art ? [] : [step.label, ...(step.substeps?.filter(s => !s.done).map(s => s.label) ?? [])]));
      if (!plan.stages.some(stage => stage.steps.length) || labels.length) labels.unshift(plan.title);
      for (const label of labels) {
        const name = /^(?:(?:quiero|necesito|debo|tengo que) +)?comprar +(.+)$/i.exec(label.trim())?.[1]?.trim();
        if (!name || names.has(name.toLowerCase()) || name.length > 160) continue;
        if (purchased.has(JSON.stringify([plan.id, name.toLowerCase()]))) continue;
        const line = { name, store: prefs.preferredStore, unit: 'und' as const, quantity: 1, aisle: inferShoppingAisle(name) };
        const entry = findPrice(line, book);
        const price = entry && getEffectivePrice(entry);
        const parsed = shoppingItemSchema.safeParse({
          ...line, id: plan.id, planId: plan.id, aisle: entry?.aisle ?? line.aisle,
          priceBookId: entry?.id, estimatedPriceCop: price?.priceCop,
          priceSource: price?.source ?? 'none',
        });
        if (!parsed.success) continue;
        names.add(name.toLowerCase());
        result.push({ plan, item: parsed.data, linked: false });
      }
    }
    return result;
  }, [plans, list.items, list.history, book, prefs.preferredStore]);
  if (!rows.length) return null;
  return (
    <details className="my-2 border-b border-[var(--line)] pb-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-3">De tus planes ({rows.length})</summary>
      {rows.map(({ plan, item, linked }) => (
        <div className="flex items-center justify-between gap-3 py-1" key={JSON.stringify([plan.id, item.name, item.id])}>
          <button className="!block min-h-11 min-w-0 flex-1 !rounded-xl !bg-transparent !px-1 text-left" onClick={() => openPlan?.(plan.id)}>
            <span className="block wrap-anywhere">{item.name}</span>
            {!linked && item.estimatedPriceCop != null && (
              <span className="block text-xs">
                {money(item.estimatedPriceCop)} estimados
                {remaining != null && (remaining < item.estimatedPriceCop
                  ? `, faltan ${money(item.estimatedPriceCop - remaining)}`
                  : `, quedarían ${money(remaining - item.estimatedPriceCop)}`)}
              </span>
            )}
            <span className="block truncate text-xs text-[var(--ink-soft)]">Ver plan «{plan.title}»</span>
          </button>
          {linked ? <span className="shrink-0">{item.inCart ? 'En carrito' : 'En lista'}</span> :
            <Button disabled={busy} className="min-h-11 shrink-0 rounded-xl px-2 text-[var(--accent)]" onClick={async () => {
              setBusy(true);
              try {
                await save({ list: { ...list, items: [...list.items, { ...item, id: crypto.randomUUID() }] } });
              } finally { setBusy(false); }
            }}>
              Añadir
            </Button>}
        </div>
      ))}
    </details>
  );
}
