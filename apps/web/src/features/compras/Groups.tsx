import { useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import {
  mergeGroupsIntoShoppingList,
  createGroupFromItems,
  filterShoppingGroups,
  upsertPriceBookFromItem,
  type RecipeFilterOptions,
  type ShoppingGroup,
} from '@laifos/core';
import { Plus, Pencil, Minus, ChefHat, BookmarkPlus, Ellipsis, Trash2 } from 'lucide-react';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { Button, Input } from './Controls';
import { groupEstimate } from './pricing';
import { useCurrency } from './currency';
import { EFFORT_LABELS, RecipeFilters } from './RecipeFilters';
import { type Controls } from './types';

export { GroupEditor } from './GroupEditor';

function GroupRowMenu({
  group,
  hasSteps,
  onEdit,
  onCook,
  onDelete,
}: {
  group: ShoppingGroup;
  hasSteps: boolean;
  onEdit: () => void;
  onCook?: () => void;
  onDelete?: () => void;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        className="group-more-btn"
        aria-label={`Opciones de ${group.name}`}
        title="Más opciones"
      >
        <Ellipsis size={17} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50" align="end" sideOffset={6}>
          <Menu.Popup className="shopping-menu">
            <Menu.Item onClick={onEdit}>
              <Pencil size={15} />
              Editar
            </Menu.Item>
            {hasSteps && onCook && (
              <Menu.Item onClick={onCook}>
                <ChefHat size={15} />
                Cocinar paso a paso
              </Menu.Item>
            )}
            {onDelete && (
              <Menu.Item className="menu-danger" onClick={onDelete}>
                <Trash2 size={15} />
                Borrar
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Groups({
  data: { list, groups, book },
  save,
  edit,
  inspect,
  onCook,
  onDelete,
  loaded,
}: Controls & {
  edit: (g: ShoppingGroup) => void;
  inspect: (g: ShoppingGroup, tab?: 'ingredients' | 'steps') => void;
  onCook?: (g: ShoppingGroup) => void;
  onDelete?: (g: ShoppingGroup) => void;
  loaded: (name: string) => void;
}) {
  const { money } = useCurrency();
  const [quickId, setQuickId] = useState('');
  const [excluded, setExcluded] = useState<string[]>([]);
  const [filters, setFilters] = useState<RecipeFilterOptions>({});

  const hasDiscoveryMeta =
    groups.filter((g) => g.effort || g.mealType || g.prepMinutes || g.onePan).length >= 2;
  const showFilters = groups.length >= 4 || hasDiscoveryMeta;
  const visibleGroups = showFilters ? filterShoppingGroups(groups, filters) : groups;

  function openQuickAdd(g: ShoppingGroup) {
    if (quickId === g.id) {
      setQuickId('');
      setExcluded([]);
    } else {
      setQuickId(g.id);
      setExcluded(g.items.filter((it) => it.pantryStaple).map((it) => it.name));
    }
  }

  return (
    <div className="groups-view">
      <div className="groups-actions">
        <Button
          variant="primary"
          onClick={() => edit({ name: '', items: [], id: crypto.randomUUID(), kind: 'group' })}
        >
          <Plus size={15} />
          Nueva receta o grupo
        </Button>
        {!!list.items.length && (
          <Button
            className="groups-secondary-action"
            onClick={() =>
              edit(createGroupFromItems(list.items, { name: '', kind: 'group', existingGroups: groups }))
            }
          >
            <BookmarkPlus size={15} />
            Guardar lista actual
          </Button>
        )}
      </div>

      {showFilters && <RecipeFilters filters={filters} onChange={setFilters} />}

      {!groups.length && (
        <p className="empty-list">
          Guarda tus compras frecuentes o recetas con pasos para añadirlas a tu lista en un toque.
        </p>
      )}

      {!!groups.length && !visibleGroups.length && (
        <p className="empty-list">No hay recetas con ese filtro.</p>
      )}

      <div className="groups-list">
        {visibleGroups.map((g) => {
          const stepsCount = g.steps?.length ?? 0;
          const isRecipe = g.kind === 'recipe' || stepsCount > 0;
          const isQuick = quickId === g.id;
          const estimate = groupEstimate(g, book, list.items, money);
          const countLabel = g.items.length === 1 ? '1 producto' : `${g.items.length} productos`;
          const summaryParts = [
            g.items.length ? countLabel : undefined,
            estimate,
            g.effort ? EFFORT_LABELS[g.effort] : undefined,
            g.prepMinutes ? `${g.prepMinutes} min` : undefined,
            stepsCount > 0 ? (stepsCount === 1 ? '1 paso' : `${stepsCount} pasos`) : '',
          ].filter(Boolean);

          return (
            <div className="group-block" key={g.id}>
              <div className="line group-row">
                <Button className="group-open" onClick={() => inspect(g, 'ingredients')}>
                  <span className="grow">
                    <span className="group-title">
                      {isRecipe && <ChefHat size={14} className="group-recipe-icon" />}
                      <span className="truncate">{g.name}</span>
                    </span>
                    <small className="group-summary">{summaryParts.join(' — ')}</small>
                  </span>
                </Button>

                <div className="group-row-actions">
                  {g.items.length > 0 && <Button
                    className="load-group"
                    aria-expanded={isQuick}
                    onClick={() => openQuickAdd(g)}
                  >
                    <Plus size={14} />
                    A la lista
                  </Button>}
                  <GroupRowMenu
                    group={g}
                    hasSteps={stepsCount > 0}
                    onEdit={() => edit(g)}
                    onCook={onCook ? () => onCook(g) : undefined}
                    onDelete={onDelete ? () => onDelete(g) : undefined}
                  />
                </div>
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
      </div>
    </div>
  );
}

export function Counter({ value, change, name }: { value: number; change: (n: number) => void; name: string }) {
  const [draft, setDraft] = useState<string>();
  return (
    <div className="counter">
      <Button aria-label={'Restar ' + name} disabled={value <= 1} onClick={() => change(Math.max(1, value - 1))}>
        <Minus size={14} />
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
        <Plus size={14} />
      </Button>
    </div>
  );
}
