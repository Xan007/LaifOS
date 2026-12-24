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
import { Plus, X, ChefHat, ChevronDown } from 'lucide-react';
import { Button, Input, Switcher } from './Controls';
import { Counter } from './Groups';
import { useCurrency } from './currency';
import { type Controls } from './types';
import { allowedUnitsForItem, fromBook, measure, suggestions, normalized, type Line } from './presentation';

export function GroupEditor({
  data: { list, groups, book },
  group,
  save,
  close,
  prefs,
}: Controls & { group: ShoppingGroup; close: () => void }) {
  const { money } = useCurrency();
  const [name, rename] = useState(group.name);
  const [q, query] = useState('');
  const [items, set] = useState(() => group.items.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) })));
  const [steps, setSteps] = useState<RecipeStep[]>(() => group.steps ?? []);
  const [showSteps, setShowSteps] = useState(() => (group.steps?.length ?? 0) > 0 || group.kind === 'recipe');
  const [servings, setServings] = useState(group.servings ? String(group.servings) : '');
  const [prepMinutes, setPrepMinutes] = useState(group.prepMinutes ? String(group.prepMinutes) : '');
  const [stepText, setStepText] = useState('');
  const [stepMinutes, setStepMinutes] = useState('');
  const [editingUnitIdx, setEditingUnitIdx] = useState<number | null>(null);

  const matches = q.trim() ? suggestions(q, book) : book.slice(0, 6);
  const activeChoices = list.items.filter(
    (li) =>
      (!q.trim() || normalized(li.name).includes(normalized(q))) &&
      !items.some((existing) => same(existing, li)),
  );

  function add(x?: Line) {
    const hit = matches.find((p) => normalized(p.name) === normalized(q) || p.ean === q.trim());
    const item =
      x ?? (hit ? fromBook(hit) : ingredientSchema.parse({ name: q, store: group.store ?? prefs.preferredStore }));
    const index = items.findIndex((i) => same(i, item));
    set(
      index < 0
        ? [...items, item]
        : items.map((i, k) => (k === index ? { ...i, quantity: i.quantity + item.quantity } : i)),
    );
    query('');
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
        <Input
          placeholder="Nombre del grupo o receta"
          value={name}
          maxLength={160}
          onChange={(e) => rename(e.target.value)}
        />

        <div className="bar">
          <Input
            placeholder="Buscar o agregar producto"
            maxLength={160}
            value={q}
            onChange={(e) => query(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && q.trim()) add();
            }}
          />
          <Button aria-label="Agregar al grupo" disabled={!q.trim()} onClick={() => add()}>
            <Plus size={17} />
          </Button>
        </div>

        {!!activeChoices.length && (
          <div className="picker-section">
            <small>En tu lista actual</small>
            <div className="picker-chips">
              {activeChoices.slice(0, 8).map((li) => (
                <Button
                  key={li.id}
                  className="picker-chip"
                  onClick={() =>
                    add({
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
                    })
                  }
                >
                  <Plus size={13} />
                  {li.name}
                </Button>
              ))}
            </div>
          </div>
        )}

        {!!matches.length && (
          <div className="picker-section">
            <small>Tus productos guardados (caché)</small>
            {matches
              .filter((p) => !items.some((existing) => existing.priceBookId === p.id))
              .slice(0, 5)
              .map((p) => (
                <Button key={p.id} className="book-row compact" onClick={() => add(fromBook(p))}>
                  <span>
                    {p.name}
                    <small>{money(p.confirmedStorePriceCop ?? p.onlinePriceCop)}</small>
                  </span>
                  <Plus size={16} />
                </Button>
              ))}
          </div>
        )}

        <div>
          {items.map((x, i) => {
            const patch = (changes: Partial<Line>) =>
              set(items.map((row, k) => (i === k ? { ...row, ...changes } : row)));
            const unitOptions = allowedUnitsForItem(x);
            const showUnitPicker = !x.priceBookId && editingUnitIdx === i;
            return (
              <div key={i} className="group-item">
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

        <div className="steps-editor-wrap">
          <Button className="review" onClick={() => setShowSteps(!showSteps)}>
            <ChefHat size={15} />
            {showSteps ? 'Ocultar paso a paso' : '+ Agregar paso a paso (receta)'}
          </Button>
          {showSteps && (
            <div className="steps-editor">
              <div className="price-pair">
                <label>
                  Porciones
                  <Input
                    inputMode="numeric"
                    placeholder="Ej. 2"
                    value={servings}
                    onChange={(e) => setServings(e.target.value)}
                  />
                </label>
                <label>
                  Tiempo (min)
                  <Input
                    inputMode="numeric"
                    placeholder="Ej. 25"
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(e.target.value)}
                  />
                </label>
              </div>
              {steps.map((st, idx) => (
                <div key={st.id} className="line step-edit-row">
                  <div className="grow">
                    <strong>Paso {idx + 1}</strong>
                    <small>
                      {st.text}
                      {st.durationMinutes ? ` (${st.durationMinutes} min)` : ''}
                    </small>
                  </div>
                  <Button
                    className="scan"
                    aria-label={`Quitar paso ${idx + 1}`}
                    onClick={() => setSteps(steps.filter((s) => s.id !== st.id))}
                  >
                    <X size={14} />
                  </Button>
                </div>
              ))}
              <div className="bar">
                <Input
                  placeholder="Describe el siguiente paso..."
                  maxLength={600}
                  value={stepText}
                  onChange={(e) => setStepText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && stepText.trim()) addStep();
                  }}
                />
                <Input
                  className="step-min-input"
                  placeholder="min"
                  inputMode="numeric"
                  maxLength={4}
                  value={stepMinutes}
                  onChange={(e) => setStepMinutes(e.target.value)}
                />
                <Button aria-label="Agregar paso" disabled={!stepText.trim()} onClick={addStep}>
                  <Plus size={16} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Button
        variant="primary"
        disabled={!items.length || !name.trim() || items.some((x) => !x.quantity)}
        onClick={async () => {
          const parsedServings = Number(servings);
          const parsedPrep = Number(prepMinutes);
          const g: ShoppingGroup = {
            ...group,
            name: name.trim(),
            kind: steps.length > 0 || showSteps ? 'recipe' : 'group',
            servings: parsedServings > 0 ? parsedServings : undefined,
            prepMinutes: Number.isInteger(parsedPrep) && parsedPrep > 0 ? parsedPrep : undefined,
            steps: steps.length > 0 ? steps : undefined,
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
        {steps.length > 0 ? 'Guardar receta' : 'Guardar grupo'}
      </Button>
    </>
  );
}
