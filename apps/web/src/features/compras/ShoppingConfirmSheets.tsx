import {
  computeShoppingSummary,
  finalizeShoppingTrip,
  type ShoppingGroup,
} from '@laifos/core';
import { Button, Input } from './Controls';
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
  const { money } = useCurrency();
  const { data, save } = controls;
  const { list, book, groups } = data;
  const { items } = list;
  const s = computeShoppingSummary(items, list.budgetCop);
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
        <div className="fields">
          <p>
            {s.checkedCount === 1 ? '1 producto' : s.checkedCount + ' productos'} por{' '}
            <strong>{money(s.inCartTotalCop)}</strong>.
            {!savingGroup && items.length > s.checkedCount && ' Pendientes: ' + (items.length - s.checkedCount) + '.'}
          </p>
          <label>
            {savingGroup ? 'Productos en carrito' : 'Guardar como grupo reutilizable (opcional)'}
            <Input
              placeholder="Nombre del grupo"
              maxLength={160}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          {groups.some((g) => g.name.toLowerCase() === name.trim().toLowerCase()) && (
            <small>Se actualizará el grupo existente.</small>
          )}
        </div>
        <div className="sheet-footer-actions">
          <Button
            variant="primary"
            className="sheet-save-btn"
            disabled={savingGroup && !name.trim()}
            onClick={async () => {
              const r = finalizeShoppingTrip(list, book, name.trim(), groups);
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
        </div>
      </>
    );
  }

  return null;
}
