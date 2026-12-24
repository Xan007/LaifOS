import { useState } from 'react';
import {
  mergeGroupsIntoShoppingList,
  calculateGroupTotalCop,
  createGroupFromItems,
  upsertPriceBookFromItem,
  type ShoppingGroup,
} from '@laifos/core';
import { Plus, Pencil, Minus, ChefHat, BookmarkPlus, ChevronRight } from 'lucide-react';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { Button, Input } from './Controls';
import { useCurrency } from './currency';
import { type Controls } from './types';

export { GroupEditor } from './GroupEditor';

export function Groups({
  data: { list, groups, book },
  save,
  edit,
  inspect,
  loaded,
}: Controls & {
  edit: (g: ShoppingGroup) => void;
  inspect: (g: ShoppingGroup, tab?: 'ingredients' | 'steps') => void;
  loaded: (name: string) => void;
}) {
  const { money } = useCurrency();
  const [quickId, setQuickId] = useState('');
  const [excluded, setExcluded] = useState<string[]>([]);

  function openQuickAdd(g: ShoppingGroup) {
    if (quickId === g.id) {
      setQuickId('');
      setExcluded([]);
    } else {
      setQuickId(g.id);
      setExcluded([]);
    }
  }

  return (
    <>
      <div className="bar groups-actions">
        <Button
          variant="primary"
          onClick={() => edit({ name: '', items: [], id: crypto.randomUUID(), kind: 'group' })}
        >
          <Plus size={16} />
          Crear grupo o receta
        </Button>
        {!!list.items.length && (
          <Button
            onClick={() =>
              edit(createGroupFromItems(list.items, { name: '', kind: 'group', existingGroups: groups }))
            }
          >
            <BookmarkPlus size={15} />
            Desde mi lista
          </Button>
        )}
      </div>

      {!groups.length && (
        <p className="empty-list">Guarda tus compras frecuentes o recetas con paso a paso para reutilizarlas en un toque.</p>
      )}

      {groups.map((g) => {
        const stepsCount = g.steps?.length ?? 0;
        const isRecipe = g.kind === 'recipe' || stepsCount > 0;
        const isQuick = quickId === g.id;
        return (
          <div className="group-block" key={g.id}>
            <div className="line group-row">
              <Button className="group-open" onClick={() => inspect(g, 'ingredients')}>
                <span className="grow">
                  <span className="group-title">
                    {isRecipe && <ChefHat size={14} />}
                    {g.name}
                  </span>
                  <small>
                    <span>{g.items.length === 1 ? '1 producto' : g.items.length + ' productos'}</span>
                    <strong>{money(calculateGroupTotalCop(g, book))}</strong>
                    {stepsCount > 0 && <span>Receta, {stepsCount} pasos</span>}
                  </small>
                </span>
                <ChevronRight size={16} />
              </Button>
              <Button className="scan" title="Editar" aria-label="Editar" onClick={() => edit(g)}>
                <Pencil size={15} />
              </Button>
              <Button className="load-group" aria-expanded={isQuick} onClick={() => openQuickAdd(g)}>
                <Plus size={15} />
                A la lista
              </Button>
            </div>

            {isQuick && (
              <div className="quick-pick">
                <small>Desmarca lo que ya tienes en casa:</small>
                <div className="quick-pick-chips">
                  {g.items.map((it, idx) => {
                    const kept = !excluded.includes(it.name);
                    return (
                      <Button
                        key={it.name + '-' + idx}
                        className="quick-pick-chip"
                        aria-pressed={kept}
                        onClick={() =>
                          setExcluded((prev) =>
                            prev.includes(it.name) ? prev.filter((x) => x !== it.name) : [...prev, it.name],
                          )
                        }
                      >
                        <TactileCheck checked={kept} size={11} className="check check-sm" />
                        {it.name}
                      </Button>
                    );
                  })}
                </div>
                <div className="bar">
                  <Button onClick={() => setQuickId('')}>Cancelar</Button>
                  <Button
                    variant="primary"
                    disabled={excluded.length >= g.items.length}
                    onClick={async () => {
                      let nextBook = book;
                      for (const it of g.items) {
                        if (!excluded.includes(it.name)) {
                          nextBook = upsertPriceBookFromItem(nextBook, {
                            ...it,
                            store: it.store ?? g.store ?? 'exito',
                          }).book;
                        }
                      }
                      const nextItems = mergeGroupsIntoShoppingList(list.items, [g], nextBook, {
                        excludeNames: excluded,
                      });
                      if (await save({ list: { ...list, items: nextItems }, book: nextBook })) {
                        setQuickId('');
                        loaded(g.name);
                      }
                    }}
                  >
                    Sumar {g.items.length - excluded.length} a mi lista
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export function Counter({ value, change, name }: { value: number; change: (n: number) => void; name: string }) {
  const [draft, setDraft] = useState<string>();
  return (
    <div className="counter">
      <Button aria-label={'Restar ' + name} disabled={value <= 1} onClick={() => change(Math.max(1, value - 1))}>
        <Minus size={15} />
      </Button>
      <Input
        aria-label={'Cantidad de ' + name}
        inputMode="decimal"
        value={draft ?? (value || '')}
        onBlur={() => setDraft(undefined)}
        onChange={(e) => {
          const raw = e.target.value.replace(',', '.');
          if (/^\d*\.?\d*$/.test(raw) && Number(raw) <= 100000) {
            setDraft(raw);
            change(Number(raw));
          }
        }}
      />
      <Button aria-label={'Sumar ' + name} disabled={value >= 100000} onClick={() => change(value + 1)}>
        <Plus size={15} />
      </Button>
    </div>
  );
}
