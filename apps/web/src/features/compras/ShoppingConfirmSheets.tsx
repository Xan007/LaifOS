import {
  computeShoppingSummary,
  finalizeShoppingTrip,
  isPackageWeightUnit,
  type ShoppingGroup,
} from '@laifos/core';
import { useRef, useState } from 'react';
import { missingLabel } from './pricing';
import { Button, Input } from './Controls';
import { ReceiptScanBlock } from './ReceiptScanBlock';
import { useCurrency } from './currency';
import type { Controls } from './types';

export function ShoppingConfirmSheets({
  controls,
  panel,
  name,
  rename,
  pendingDeleteGroup,
  close,
  notify,
  exitStore,
}: {
  controls: Controls;
  panel: string;
  name: string;
  rename: (s: string) => void;
  pendingDeleteGroup?: ShoppingGroup;
  close: () => void;
  notify: (msg: string) => void;
  exitStore: () => void;
}) {
  const { money, formatDraft, parse, symbol } = useCurrency();
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [saveGroup, setSaveGroup] = useState(false);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const { data, save, prefs, vault } = controls;
  const { list, book, groups } = data;
  const { items } = list;
  const cartItems = items.filter((x) => x.inCart);
  const incomplete = cartItems.filter((x) => x.confirmedPriceCop == null && x.estimatedPriceCop == null);
  const receiptMatchedIds = Object.keys(prices).filter((id) => !incomplete.some((x) => x.id === id));
  const editableItems = [
    ...incomplete,
    ...cartItems.filter((x) => receiptMatchedIds.includes(x.id)),
  ];
  const priced = items.map((item) => {
    const raw = prices[item.id];
    if (!raw || !item.inCart) return item;
    return { ...item, confirmedPriceCop: parse(raw), priceSource: 'store' as const };
  });
  const invalid = editableItems.some((x) => prices[x.id] && parse(prices[x.id]) == null);
  const missing = priced.filter((x) => x.inCart && x.confirmedPriceCop == null && x.estimatedPriceCop == null).length;
  const s = computeShoppingSummary(priced, list.budgetCop);
  const savingGroup = panel === 'Guardar como grupo';

  if (panel === 'Borrar receta o grupo' && pendingDeleteGroup) {
    return (
      <>
        <div className="fields">
          <p>
            Se eliminará <strong>{pendingDeleteGroup.name}</strong> de tus recetas y grupos guardados. Los productos
            que ya estén en tu lista no se borrarán.
          </p>
        </div>
        <div className="sheet-footer-actions">
          <Button onClick={close}>Cancelar</Button>
          <Button
            className="remove sheet-save-btn"
            onClick={async () => {
              const nextGroups = groups.filter((g) => g.id !== pendingDeleteGroup.id);
              if (await save({ groups: nextGroups })) {
                notify(`Eliminado: ${pendingDeleteGroup.name}`);
                close();
              }
            }}
          >
            Borrar definitivamente
          </Button>
        </div>
      </>
    );
  }

  if (panel === 'Vaciar lista') {
    return (
      <>
        <div className="fields">
          <p>
            Se quitarán {items.length === 1 ? '1 producto' : `los ${items.length} productos`} de tu lista actual. Tus
            recetas, grupos y precios guardados se mantienen intactos.
          </p>
        </div>
        <div className="sheet-footer-actions">
          <Button onClick={close}>Cancelar</Button>
          <Button
            className="remove sheet-save-btn"
            onClick={async () => {
              if (await save({ list: { ...list, items: [] } })) {
                notify('Lista vaciada');
                close();
              }
            }}
          >
            Vaciar lista
          </Button>
        </div>
      </>
    );
  }

  if (panel === 'Finalizar compra' || savingGroup) {
    return (
      <>
        <div ref={fieldsRef} className="fields">
          {missing ? (
            <p role="status">Subtotal conocido: <strong>{money(s.inCartTotalCop)}</strong>. {missingLabel(missing)}</p>
          ) : <p>
            {s.checkedCount === 1 ? '1 producto' : s.checkedCount + ' productos'} por{' '}
            <strong>{money(s.inCartTotalCop)}</strong>.
            {!savingGroup && items.length > s.checkedCount && ' Pendientes: ' + (items.length - s.checkedCount) + '.'}
          </p>}
          {!savingGroup && cartItems.length > 0 && (
            <ReceiptScanBlock
              vault={vault}
              proactiveAi={prefs.proactiveAi}
              cartItems={cartItems}
              onApplyPrices={(matched) => {
                setPrices((prev) => {
                  const next = { ...prev };
                  for (const [id, cop] of Object.entries(matched)) {
                    next[id] = formatDraft(String(cop));
                  }
                  return next;
                });
              }}
            />
          )}
          {!savingGroup && editableItems.map(item => (
            <label key={item.id}>
              {item.name} — precio por{' '}
              {isPackageWeightUnit(item.unit) ? `${item.quantity} ${item.unit}` : item.unit} ({symbol})
              <Input inputMode="decimal" placeholder="Sin precio" value={prices[item.id] ?? ''}
                onChange={e => {
                  const raw = e.target.value;
                  const value = /[-−]/.test(raw) ? raw : formatDraft(raw);
                  setPrices(old => ({ ...old, [item.id]: value }));
                }} />
            </label>
          ))}
          {invalid && <p role="alert">Revisa los precios antes de continuar.</p>}
          {!savingGroup && (
            <Button aria-pressed={saveGroup} onClick={() => {
              if (saveGroup) rename('');
              setSaveGroup(!saveGroup);
            }}>
              {saveGroup ? 'No guardar grupo' : 'Guardar como grupo'}
            </Button>
          )}
          {(savingGroup || saveGroup) && <label>
            Nombre del grupo
            <Input
              placeholder="Nombre del grupo"
              maxLength={160}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>}
          {groups.some((g) => g.name.toLowerCase() === name.trim().toLowerCase()) && (
            <small>Se actualizará el grupo existente.</small>
          )}
        </div>
        <div className="sheet-footer-actions">
          {missing > 0 && !savingGroup ? (
            <>
              <Button
                type="button"
                variant="primary"
                className="sheet-save-btn"
                onClick={() => {
                  const target =
                    fieldsRef.current?.querySelector<HTMLInputElement>('input[placeholder="Sin precio"]:placeholder-shown') ??
                    fieldsRef.current?.querySelector<HTMLInputElement>('input[placeholder="Sin precio"]');
                  target?.focus();
                }}
              >
                Completar precios
              </Button>
              <Button
                className="sheet-save-btn"
                disabled={invalid}
                onClick={async () => {
                  const r = finalizeShoppingTrip({ ...list, items: priced }, book, name.trim(), groups);
                  const next = r.group ? [r.group, ...groups.filter((g) => g.id !== r.group?.id)] : groups;
                  if (await save({ list: r.list, book: r.book, groups: next })) {
                    close();
                    exitStore();
                  }
                }}
              >
                Finalizar con total parcial
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              className="sheet-save-btn"
              disabled={invalid || (savingGroup && !name.trim())}
              onClick={async () => {
                const r = finalizeShoppingTrip({ ...list, items: priced }, book, name.trim(), groups);
                const next = r.group ? [r.group, ...groups.filter((g) => g.id !== r.group?.id)] : groups;
                if (await save(savingGroup ? { groups: next } : { list: r.list, book: r.book, groups: next })) {
                  close();
                  if (!savingGroup) exitStore();
                  else notify('Grupo guardado');
                }
              }}
            >
              {savingGroup ? 'Guardar grupo' : 'Confirmar compra'}
            </Button>
          )}
        </div>
      </>
    );
  }

  return null;
}
