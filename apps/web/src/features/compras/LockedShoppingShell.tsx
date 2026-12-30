import { useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ArrowLeft, Check, ChevronDown, Lock } from 'lucide-react';
import {
  aisles,
  computeShoppingItemTotalCop,
  computeShoppingSummary,
  type ShoppingItem,
} from '@laifos/core';
import { defaults, SPRING_GENTLE, timing } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { useSmartWakeLock } from '../training/hooks/useSmartWakeLock';
import { Button } from './Controls';
import { CurrencyContext, exchange } from './currency';
import { InlinePrice } from './InlinePrice';
import { CookModeView } from './cook/CookModeView';
import {
  scratchpadToCookGroup,
  writeStoreScratchpad,
  type ActiveShoppingScratchpad,
  type ScratchpadStoreItem,
  type ShoppingStoreScratchpad,
} from './shoppingScratchpad';
import { labels } from './types';
import './shopping.css';

function toSummaryItems(items: readonly ScratchpadStoreItem[]): ShoppingItem[] {
  return items.map((x) => ({
    ...x,
    store: 'exito',
  }));
}

function LockedStoreView({
  initial,
  onExitToUnlock,
  onFinishedPendingSave,
}: {
  initial: ShoppingStoreScratchpad;
  onExitToUnlock: () => void;
  onFinishedPendingSave: (pending: ShoppingStoreScratchpad) => void;
}) {
  const [items, setItems] = useState<ScratchpadStoreItem[]>(initial.items);
  const [priceId, setPriceId] = useState('');
  const [cartExpanded, setCartExpanded] = useState(true);
  const fx = useMemo(() => ({ ...exchange('COP', {}), rates: {}, request: () => {}, status: '' }), []);

  useSmartWakeLock({ autoWake: true, manualLock: false, backgroundAlertAtMs: null });

  const summaryItems = useMemo(() => toSummaryItems(items), [items]);
  const summary = computeShoppingSummary(summaryItems, initial.budgetCop);
  const pending = items.filter((x) => !x.inCart);
  const cart = items.filter((x) => x.inCart);

  function persist(nextItems: ScratchpadStoreItem[], status: 'active' | 'pending_save' = 'active') {
    setItems(nextItems);
    return writeStoreScratchpad(
      { items: toSummaryItems(nextItems), budgetCop: initial.budgetCop },
      [],
      {
        status,
        startedAt: initial.startedAt,
        finishedAt: status === 'pending_save' ? new Date().toISOString() : undefined,
      },
    );
  }

  function toggleItem(item: ScratchpadStoreItem) {
    if (!item.inCart) {
      playCheckSoft();
      triggerHaptic('light');
    }
    persist(items.map((x) => (x.id === item.id ? { ...x, inCart: !x.inCart } : x)));
  }

  function confirmPrice(item: ScratchpadStoreItem, value: number) {
    persist(
      items.map((x) =>
        x.id === item.id
          ? { ...x, confirmedPriceCop: value, estimatedPriceCop: value, priceSource: 'store' }
          : x,
      ),
    );
    setPriceId('');
  }

  function finishLocked() {
    const pendingDraft = persist(items, 'pending_save');
    onFinishedPendingSave(pendingDraft);
  }

  function renderRow(x: ScratchpadStoreItem) {
    const amount = x.confirmedPriceCop ?? x.estimatedPriceCop;
    const lineTotal = amount != null ? computeShoppingItemTotalCop(x) : undefined;
    const isStore = x.priceSource === 'store' && amount != null;
    return (
      <div key={x.id} className="grocery-row-wrap">
        <div className="line grocery">
          <Button
            className="mark"
            aria-label={x.name}
            aria-pressed={x.inCart}
            onClick={() => toggleItem(x)}
          >
            <TactileCheck checked={x.inCart} size={18} />
          </Button>
          <div className="description min-w-0" style={{ opacity: x.inCart ? 0.55 : 1 }}>
            <div className="item">
              <span className="product-name" style={{ textDecoration: x.inCart ? 'line-through' : 'none' }}>
                {x.name}
              </span>
              {x.measureText && (
                <span className="row-subline">
                  <span className="row-qty">{x.measureText}</span>
                </span>
              )}
            </div>
          </div>
          <div className="row-trailing">
            <Button
              className={'price ' + (isStore ? 'is-store' : amount != null ? 'is-web' : 'is-none')}
              onClick={() => setPriceId(priceId === x.id ? '' : x.id)}
            >
              <span className="price-main">
                {isStore && <Check size={11} strokeWidth={2.5} className="price-check" />}
                {fx.money(lineTotal)}
              </span>
            </Button>
          </div>
          <AnimatePresence>
            {priceId === x.id && (
              <InlinePrice
                name={x.name}
                amount={amount}
                priceSource={x.priceSource}
                quantity={x.quantity}
                itemUnit={x.unit}
                measureLabel={x.measureText}
                save={(v) => confirmPrice(x, v)}
                close={() => setPriceId('')}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  const left = initial.budgetCop == null ? undefined : initial.budgetCop - summary.inCartTotalCop;

  return (
    <CurrencyContext.Provider value={fx}>
      <div className="min-h-svh bg-[var(--bg-canvas)] px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(110px+env(safe-area-inset-bottom,0px))] text-[var(--ink)] sm:px-6">
        <section className="market market-page mx-auto w-full max-w-2xl">
          <div className="locked-shop-header">
            <Button onClick={onExitToUnlock}>
              <ArrowLeft size={15} />
              Desbloquear
            </Button>
            <span className="locked-shop-badge">
              <Lock size={12} aria-hidden />
              Bóveda bloqueada
            </span>
          </div>

          <div className="market-top">
            <div className="budget-row">
              <div className="budget-left">
                <div className="budget-headline">
                  <RollingNumber
                    value={fx.money(summary.inCartTotalCop)}
                    ariaLabel={fx.money(summary.inCartTotalCop)}
                  />
                  {initial.budgetCop != null && (
                    <span className="budget-caption">de {fx.money(initial.budgetCop)}</span>
                  )}
                </div>
                <span className="budget-caption">En carrito</span>
              </div>
              {left != null && (
                <div className="budget-right">
                  <span className={`budget-remaining ${left < 0 ? 'avoid' : ''}`}>
                    {left < 0 ? 'Te pasas por ' : 'Quedan '}
                    {fx.money(Math.abs(left))}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="in-store">
            {aisles.options.flatMap((a) => {
              const subset = pending.filter((x) => x.aisle === a);
              return subset.length
                ? [
                    <h3 key={'aisle-' + a} className="aisle">
                      {labels[a]}
                    </h3>,
                    ...subset.map(renderRow),
                  ]
                : [];
            })}

            {cart.length > 0 && (
              <>
                <div className="cart-heading">
                  <Button onClick={() => setCartExpanded((v) => !v)} aria-expanded={cartExpanded}>
                    <ChevronDown size={15} />
                    En carrito ({cart.length})
                  </Button>
                  <span>{fx.money(summary.inCartTotalCop)}</span>
                </div>
                {cartExpanded && cart.map(renderRow)}
              </>
            )}
          </div>

          {cart.length > 0 && (
            <div className="market checkout-fixed">
              <div className="checkout-progress-track" aria-hidden="true">
                <motion.div
                  className="checkout-progress-fill"
                  animate={{ scaleX: items.length ? cart.length / items.length : 0 }}
                  transition={SPRING_GENTLE}
                />
              </div>
              <Button variant="primary" onClick={finishLocked}>
                <span>{pending.length === 0 ? 'Todo en el carrito — Guardar al desbloquear' : 'Terminar compra'}</span>
                <span>{fx.money(summary.inCartTotalCop)}</span>
              </Button>
            </div>
          )}
        </section>
      </div>
    </CurrencyContext.Provider>
  );
}

/**
 * Isolated shopping/cook surface rendered ONLY while the E2EE vault is genuinely locked
 * (encryption keys cleared from memory). Contains zero navigation chrome, zero private notes,
 * and zero access to Journal, Plans, Habits, Settings, or history.
 */
export function LockedShoppingShell({
  scratchpad,
  onExitToUnlock,
  onFinishedPendingSave,
}: {
  scratchpad: ActiveShoppingScratchpad;
  onExitToUnlock: () => void;
  onFinishedPendingSave: (draft: ShoppingStoreScratchpad) => void;
}) {
  const cookGroup = useMemo(
    () => (scratchpad.kind === 'cook' ? scratchpadToCookGroup(scratchpad) : null),
    [scratchpad],
  );

  return (
    <MotionConfig reducedMotion="user" transition={defaults}>
      {scratchpad.kind === 'cook' && cookGroup ? (
        <motion.div initial={{ opacity: 0.9 }} animate={{ opacity: 1 }} transition={timing.quick} className="market">
          <CookModeView
            group={cookGroup}
            scale={scratchpad.scale}
            initialStage={scratchpad.stage}
            initialTimers={scratchpad.timers}
            initialCompletedStepIds={scratchpad.completedStepIds}
            initialMessages={scratchpad.coachMessages}
            vaultLocked
            onExit={onExitToUnlock}
          />
        </motion.div>
      ) : (
        <LockedStoreView
          initial={scratchpad as ShoppingStoreScratchpad}
          onExitToUnlock={onExitToUnlock}
          onFinishedPendingSave={onFinishedPendingSave}
        />
      )}
    </MotionConfig>
  );
}
