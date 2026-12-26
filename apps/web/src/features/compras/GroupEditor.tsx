import { useState } from 'react';
import {
  purchaseUnit,
  findPrice,
  same,
  ingredientSchema,
  upsertPriceBookFromItem,
  type RecipeStep,
  type ShoppingGroup,
} from '@laifos/core';
import { Plus, X, ChevronDown } from 'lucide-react';
import { Button, Input, Switcher } from './Controls';
import { GroupEditorPickers } from './GroupEditorPickers';
import { GroupStepsEditor } from './GroupStepsEditor';
import { Counter } from './Groups';
import { useCurrency } from './currency';
import { type Controls } from './types';
import { allowedUnitsForItem, fromBook, measure, suggestions, normalized, type Line } from './presentation';

export function GroupEditor({
  data: { list, groups, book },
  group,
  save,
  close,
  onDelete,
  prefs,
}: Controls & {
  group: ShoppingGroup;
  close: () => void;
  onDelete?: (g: ShoppingGroup) => void;
}) {
  const { money } = useCurrency();
  const isExisting = groups.some((g) => g.id === group.id);
  const [kind, setKind] = useState<'group' | 'recipe'>(() =>
    group.kind === 'recipe' || (group.steps?.length ?? 0) > 0 ? 'recipe' : 'group',
  );
  const [name, rename] = useState(group.name);
  const [q, query] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [items, set] = useState(() => group.items.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) })));
  const [steps, setSteps] = useState<RecipeStep[]>(() => group.steps ?? []);
  const [servings, setServings] = useState(group.servings ? String(group.servings) : '');
  const [prepMinutes, setPrepMinutes] = useState(group.prepMinutes ? String(group.prepMinutes) : '');
  const [stepText, setStepText] = useState('');
  const [stepMinutes, setStepMinutes] = useState('');
  const [editingUnitIdx, setEditingUnitIdx] = useState<number | null>(null);

  const trimmedQuery = q.trim();
  const savedMatches = trimmedQuery
    ? suggestions(trimmedQuery, book).filter((p) => !items.some((existing) => existing.priceBookId === p.id))
    : [];
  const activeChoices = list.items.filter(
    (li) =>
      (!trimmedQuery || normalized(li.name).includes(normalized(trimmedQuery))) &&
      !items.some((existing) => same(existing, li)),
  );

  function add(x?: Line) {
    const hit = savedMatches.find((p) => normalized(p.name) === normalized(trimmedQuery) || p.ean === trimmedQuery);
    const item =
      x ??
      (hit
        ? fromBook(hit)
        : ingredientSchema.parse({ name: trimmedQuery, store: group.store ?? prefs.preferredStore }));
    const index = items.findIndex((i) => same(i, item));
    set(
      index < 0
        ? [...items, item]
        : items.map((i, k) => (k === index ? { ...i, quantity: i.quantity + item.quantity } : i)),
    );
    query('');
  }

  function importAllFromList() {
    if (!activeChoices.length) return;
    set((prev) => [
      ...prev,
      ...activeChoices.map((li) => ({
        name: li.name,
        quantity: li.quantity,
        unit: li.unit,
        aisle: li.aisle,
        store: li.store,
        ean: li.ean,
        plu: li.plu,
        brand: li.brand,
        packageSize: li.packageSize,
        priceBookId: li.priceBookId,
        estimatedPriceCop: li.confirmedPriceCop ?? li.estimatedPriceCop,
        listPriceCop: li.listPriceCop,
        note: li.note,
      })),
    ]);
    setShowImport(false);
  }

  function addStep() {
    const trimmed = stepText.trim();
    if (!trimmed) return;
    const mins = Number(stepMinutes);
    setSteps((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        text: trimmed,
        durationMinutes: Number.isInteger(mins) && mins > 0 ? mins : undefined,
      },
    ]);
    setStepText('');
    setStepMinutes('');
  }

  return (
    <>
      <div className="fields">
        <Switcher
          label="Tipo de conjunto"
          options={['group', 'recipe'] as const}
          current={kind}
          select={setKind}
          format={(k) => (k === 'group' ? 'Grupo de compras' : 'Receta')}
        />

        <Input
          placeholder={kind === 'recipe' ? 'Nombre de la receta' : 'Nombre del grupo'}
          value={name}
          maxLength={160}
          onChange={(e) => rename(e.target.value)}
        />

        <div className="group-add-block">
          <div className="bar">
            <Input
              placeholder="Buscar o agregar producto"
              maxLength={160}
              value={q}
              onChange={(e) => query(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button aria-label="Agregar al grupo" disabled={!trimmedQuery} onClick={() => add()}>
              <Plus size={17} />
            </Button>
          </div>
          <GroupEditorPickers
            trimmedQuery={trimmedQuery}
            activeChoices={activeChoices}
            savedMatches={savedMatches}
            showImport={showImport}
            onToggleImport={() => setShowImport((v) => !v)}
            onAdd={(line) => add(line)}
            onImportAll={importAllFromList}
            money={money}
          />
        </div>

        {!!items.length && (
          <div className="group-items-list">
            {items.map((x, i) => {
              const patch = (changes: Partial<Line>) =>
                set(items.map((row, k) => (i === k ? { ...row, ...changes } : row)));
              const unitOptions = allowedUnitsForItem(x);
              const showUnitPicker = !x.priceBookId && editingUnitIdx === i;
              return (
                <div key={`${x.name}-${i}`} className="group-item">
                  <div className="line">
                    <div className="grow">
                      {x.name}
                      <small>
                        {x.priceBookId ? (
                          measure(x, book)
                        ) : (
                          <Button
                            className="unit-pill"
                            aria-expanded={showUnitPicker}
                            onClick={() => setEditingUnitIdx(showUnitPicker ? null : i)}
                          >
                            {measure(x, book)}
                            <ChevronDown size={12} />
                          </Button>
                        )}
                      </small>
                    </div>
                    <Counter name={x.name} value={x.quantity} change={(quantity) => patch({ quantity })} />
                    <Button
                      className="scan"
                      aria-label={'Quitar ' + x.name}
                      onClick={() => {
                        if (editingUnitIdx === i) setEditingUnitIdx(null);
                        set(items.filter((_, k) => k !== i));
                      }}
                    >
                      <X size={15} />
                    </Button>
                  </div>
                  {showUnitPicker && (
                    <div className="unit-drawer">
                      <Switcher
                        label="Unidad"
                        current={x.unit}
                        options={unitOptions}
                        select={(unit) => {
                          patch({ unit });
                          setEditingUnitIdx(null);
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {kind === 'recipe' && (
          <GroupStepsEditor
            servings={servings}
            setServings={setServings}
            prepMinutes={prepMinutes}
            setPrepMinutes={setPrepMinutes}
            steps={steps}
            setSteps={setSteps}
            stepText={stepText}
            setStepText={setStepText}
            stepMinutes={stepMinutes}
            setStepMinutes={setStepMinutes}
            addStep={addStep}
          />
        )}
      </div>

      <div className="sheet-footer-actions">
        {isExisting && onDelete && (
          <Button className="remove" onClick={() => onDelete(group)}>
            Borrar
          </Button>
        )}
        <Button
          variant="primary"
          className="sheet-save-btn"
          disabled={!items.length || !name.trim() || items.some((x) => !x.quantity)}
          onClick={async () => {
            const parsedServings = Number(servings);
            const parsedPrep = Number(prepMinutes);
            const g: ShoppingGroup = {
              ...group,
              name: name.trim(),
              kind,
              servings: kind === 'recipe' && parsedServings > 0 ? parsedServings : undefined,
              prepMinutes:
                kind === 'recipe' && Number.isInteger(parsedPrep) && parsedPrep > 0 ? parsedPrep : undefined,
              steps: kind === 'recipe' && steps.length > 0 ? steps : undefined,
              items,
              store: group.store ?? prefs.preferredStore,
            };
            let nextBook = book;
            for (const it of items) {
              nextBook = upsertPriceBookFromItem(nextBook, {
                ...it,
                store: it.store ?? g.store ?? prefs.preferredStore,
              }).book;
            }
            if (await save({ groups: [g, ...groups.filter((a) => a.id !== g.id)], book: nextBook })) close();
          }}
        >
          {kind === 'recipe' ? 'Guardar receta' : 'Guardar grupo'}
        </Button>
      </div>
    </>
  );
}
