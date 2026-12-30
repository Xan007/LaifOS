import { useState } from 'react';
import {
  purchaseUnit,
  findPrice,
  same,
  ingredientSchema,
  upsertPriceBookFromItem,
  type RecipeEffort,
  type RecipeMealType,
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
  const [activeMinutes, setActiveMinutes] = useState(group.activeMinutes ? String(group.activeMinutes) : '');
  const [cookMinutes, setCookMinutes] = useState(group.cookMinutes ? String(group.cookMinutes) : '');
  const [restMinutes, setRestMinutes] = useState(group.restMinutes ? String(group.restMinutes) : '');
  const [equipmentText, setEquipmentText] = useState((group.equipment ?? []).join(', '));
  const [effort, setEffort] = useState<RecipeEffort | undefined>(group.effort);
  const [mealType, setMealType] = useState<RecipeMealType | undefined>(group.mealType);
  const [onePan, setOnePan] = useState(Boolean(group.onePan));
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

  const hasDraft = !!stepText.trim();
  const isRecipe = kind === 'recipe';
  const validTime = !stepMinutes.trim() || (Number.isInteger(+stepMinutes) && +stepMinutes > 0 && +stepMinutes <= 1440);
  const stepError = !isRecipe ? '' : !validTime || (stepMinutes.trim() && !hasDraft)
    ? 'Revisa el paso y sus minutos.'
    : steps.some((s) => !s.text.trim()) ? 'Completa o quita el paso vacío.'
    : hasDraft && steps.length >= 40 ? 'Ya hay 40 pasos. Puedes juntar dos.' : '';

  function withDraft() {
    if (!hasDraft) return steps;
    return [...steps, {
      id: crypto.randomUUID(),
      text: stepText.trim(),
      durationMinutes: Number(stepMinutes) || undefined,
    }];
  }

  function addStep() {
    if (!hasDraft || stepError) return;
    setSteps(withDraft());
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
                        <Button
                          className="unit-pill"
                          aria-pressed={Boolean(x.pantryStaple)}
                          onClick={() => patch({ pantryStaple: x.pantryStaple ? undefined : true })}
                        >
                          {x.pantryStaple ? 'Despensa ✓' : 'Despensa'}
                        </Button>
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
            activeMinutes={activeMinutes}
            setActiveMinutes={setActiveMinutes}
            cookMinutes={cookMinutes}
            setCookMinutes={setCookMinutes}
            restMinutes={restMinutes}
            setRestMinutes={setRestMinutes}
            equipmentText={equipmentText}
            setEquipmentText={setEquipmentText}
            effort={effort}
            setEffort={setEffort}
            mealType={mealType}
            setMealType={setMealType}
            onePan={onePan}
            setOnePan={setOnePan}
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

      {stepError && <small role="status">{stepError}</small>}
      <div className="sheet-footer-actions">
        {isExisting && onDelete && (
          <Button className="remove" onClick={() => onDelete(group)}>
            Borrar
          </Button>
        )}
        <Button
          variant="primary"
          className="sheet-save-btn"
          disabled={!!stepError || (!items.length && !(isRecipe && (steps.length || hasDraft))) ||
            !name.trim() || items.some((x) => !x.quantity)}
          onClick={async () => {
            const parsedServings = Number(servings);
            const parsedPrep = Number(prepMinutes);
            const parsedActive = Number(activeMinutes);
            const parsedCook = Number(cookMinutes);
            const parsedRest = Number(restMinutes);
            const parsedEquipment = equipmentText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 16);
            const g: ShoppingGroup = {
              ...group,
              name: name.trim(),
              kind,
              servings: kind === 'recipe' && parsedServings > 0 ? parsedServings : undefined,
              prepMinutes:
                kind === 'recipe' && Number.isInteger(parsedPrep) && parsedPrep > 0 ? parsedPrep : undefined,
              activeMinutes:
                kind === 'recipe' && Number.isInteger(parsedActive) && parsedActive > 0 ? parsedActive : undefined,
              cookMinutes:
                kind === 'recipe' && Number.isInteger(parsedCook) && parsedCook > 0 ? parsedCook : undefined,
              restMinutes:
                kind === 'recipe' && Number.isInteger(parsedRest) && parsedRest > 0 ? parsedRest : undefined,
              equipment: kind === 'recipe' && parsedEquipment.length ? parsedEquipment : undefined,
              effort: kind === 'recipe' ? effort : undefined,
              mealType: kind === 'recipe' ? mealType : undefined,
              onePan: kind === 'recipe' && onePan ? true : undefined,
              steps: isRecipe && (steps.length || hasDraft) ? withDraft() : undefined,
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
