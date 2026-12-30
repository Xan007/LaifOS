import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { activeId, priceBookSchema, shoppingItemSchema, type ShoppingListState } from '@laifos/core';

vi.mock('../src/features/updates/UpdateNotice', () => ({ UpdateNotice: () => null }));
vi.mock('../src/features/vault/screens/NativeDownloadModal', () => ({ NativeAccess: () => null }));

import {
  ACTIVE_SHOPPING_STORAGE_KEY,
  SHOPPING_SCRATCHPAD_TTL_MS,
  clearActiveShoppingScratchpad,
  readActiveShoppingScratchpad,
  reconcileStoreScratchpad,
  writeCookScratchpad,
  writeStoreScratchpad,
} from '../src/features/compras/shoppingScratchpad';
import { LockedShoppingShell } from '../src/features/compras/LockedShoppingShell';
import { UnlockScreen } from '../src/features/vault/screens/UnlockScreen';
import { demo } from '../src/features/compras/mocks/demo';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe('Compras E2EE Split-Lock (Store Mode & Cook Mode)', () => {
  it('sanitizes private fields from store scratchpad, expires after 6h, and reconciles locked checkout cleanly', () => {
    const storage = createMemoryStorage();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: storage, dispatchEvent: () => true },
    });

    try {
      const secretList: ShoppingListState = {
        id: activeId,
        budgetCop: 60000,
        items: [
          shoppingItemSchema.parse({
            id: 'item-1',
            name: 'Lentejas',
            quantity: 1,
            unit: 'paq',
            packageSize: 500,
            aisle: 'despensa',
            note: 'NOTA PRIVADA QUE NO DEBE SALIR',
            ean: '7701234567890',
            plu: '12345',
            estimatedPriceCop: 3800,
            priceSource: 'web',
            inCart: false,
          }),
          shoppingItemSchema.parse({
            id: 'item-2',
            name: 'Aguacate',
            quantity: 2,
            unit: 'und',
            aisle: 'frutas_verduras',
            estimatedPriceCop: 4000,
            priceSource: 'web',
            inCart: false,
          }),
        ],
      };

      const draft = writeStoreScratchpad(secretList, []);
      const raw = storage.getItem(ACTIVE_SHOPPING_STORAGE_KEY)!;
      expect(raw).not.toContain('NOTA PRIVADA');
      expect(raw).not.toContain('7701234567890');
      expect(raw).not.toContain('12345');

      const restored = readActiveShoppingScratchpad(draft.updatedAt + 1000);
      expect(restored?.kind).toBe('store');
      expect(restored?.kind === 'store' && restored.items).toHaveLength(2);

      // Expires after 6 hours
      expect(readActiveShoppingScratchpad(draft.updatedAt + SHOPPING_SCRATCHPAD_TTL_MS + 1000)).toBeNull();

      // Reconcile pending_save after user checked off Lentejas and confirmed $3.500 while locked
      const lockedFinished = writeStoreScratchpad(
        {
          budgetCop: 60000,
          items: [
            { ...secretList.items[0], inCart: true, confirmedPriceCop: 3500, estimatedPriceCop: 3500, priceSource: 'store' },
            secretList.items[1],
          ],
        },
        [],
        { status: 'pending_save', finishedAt: '2026-12-29T16:00:00.000Z' },
      );

      const reconciled = reconcileStoreScratchpad(
        secretList,
        [priceBookSchema.parse({ id: 'b1', name: 'Lentejas', unit: 'g', packageSize: 500, onlinePriceCop: 3800 })],
        lockedFinished,
      );
      expect(reconciled.finalized).toBe(true);
      expect(reconciled.list.items).toHaveLength(1);
      expect(reconciled.list.items[0].name).toBe('Aguacate');
      expect(reconciled.list.history?.[0]?.totalCop).toBe(3500);
      expect(reconciled.book[0].confirmedStorePriceCop).toBe(3500);

      clearActiveShoppingScratchpad();
      expect(storage.getItem(ACTIVE_SHOPPING_STORAGE_KEY)).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  });

  it('renders LockedShoppingShell with Bóveda bloqueada badge for both Store and Cook modes without private notes', () => {
    const storeDraft = writeStoreScratchpad(demo.data.list, demo.data.book);
    const storeHtml = renderToStaticMarkup(
      <LockedShoppingShell
        scratchpad={storeDraft}
        onExitToUnlock={() => {}}
        onFinishedPendingSave={() => {}}
      />,
    );
    expect(storeHtml).toContain('Bóveda bloqueada');
    expect(storeHtml).toContain('Queso campesino');
    expect(storeHtml).not.toContain('Escoger dos medianos firmes');
    expect(storeHtml).not.toContain('Ajustes');

    const cookDraft = writeCookScratchpad({
      group: demo.data.groups[0],
      book: demo.data.book,
      scale: 1,
      stage: 0,
      timers: [],
    });
    const cookHtml = renderToStaticMarkup(
      <LockedShoppingShell
        scratchpad={cookDraft}
        onExitToUnlock={() => {}}
        onFinishedPendingSave={() => {}}
      />,
    );
    expect(cookHtml).toContain('Desbloquear');
    expect(cookHtml).toContain('Pon agua a hervir');
    expect(cookHtml).toContain('Olla');
    expect(cookHtml).toContain('Sartén');
    expect(cookHtml).not.toContain('>Duda<');
  });

  it('shows private shopping reminder on UnlockScreen without leaking product names', () => {
    const html = renderToStaticMarkup(
      <UnlockScreen
        onUnlock={async () => {}}
        onEnterSealed={() => {}}
        onOpenRestore={() => {}}
        pendingShopping
        resumableShoppingKind="store"
        onResumeLockedShopping={() => {}}
      />,
    );
    expect(html).toContain('Desbloquea para guardar tu compra cifrada');
    expect(html).toContain('Retomar compra en tienda');
  });
});
