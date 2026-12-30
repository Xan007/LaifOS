import { useState } from 'react';
import {
  mergeGroupsIntoShoppingList,
  parseRecipeOrPromptToShoppingItems,
  upsertPriceBookFromItem,
  type ShoppingGroup,
  incomingSchema,
} from '@laifos/core';
import { Button, Chip, Switcher } from './Controls';
import { Check, ChefHat } from 'lucide-react';
import { useCurrency } from './currency';
import { type Controls } from './types';
import { ask } from './ask';
export function Recipe({
  initial,
  close,
  data: { list, book },
  save,
  prefs,
  vault,
}: Controls & { initial: string; close: () => void }) {
  const fx = useCurrency();
  const { money } = fx;
  const [text, type] = useState(initial),
    [scale, set] = useState(1),
    [omit, skip] = useState<number[]>([]),
    [error, say] = useState('');
  const [ai, preview] = useState<ShoppingGroup['items']>(),
    [budget, limit] = useState<number>();
  const rows = (ai ?? parseRecipeOrPromptToShoppingItems(text)).map((x) => ({ ...x, quantity: x.quantity * scale }));
  const selected = rows.filter((_, i) => !omit.includes(i));
  const invalid = selected.some((x) => !x.name || x.name.length > 160 || x.quantity <= 0 || x.quantity > 100000);
  async function generate() {
    try {
      const result = incomingSchema.parse(await ask(vault, text));
      preview(result.items);
      limit(result.budgetCop);
      skip([]);
      say('');
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      say(
        msg && msg !== 'Consulta cancelada.'
          ? msg
          : msg === 'Consulta cancelada.'
            ? ''
            : 'No se obtuvo una propuesta. Revisa tus proveedores de IA en Ajustes o escribe un producto por línea.',
      );
    }
  }
  return (
    <>
      <div className="fields">
        <label>
          Receta o idea
          <textarea
            rows={4}
            maxLength={4000}
            value={text}
            onChange={(e) => {
              type(e.target.value);
              skip([]);
              preview(undefined);
              limit(undefined);
            }}
            placeholder="Un ingrediente por línea, por ejemplo 2 kg de arroz"
          />
        </label>
        <div className="recipe-controls">
          <Switcher
            label="Multiplicar cantidades"
            current={scale}
            select={set}
            options={[1, 2, 4]}
            format={(n) => '×' + n}
          />
          {
            <Button disabled={!text} onClick={generate}>
              <ChefHat size={16} />
              Proponer con IA
            </Button>
          }
        </div>
        {invalid && <p>Revisa las cantidades y usa un nombre corto por producto.</p>}
        {error && <p role="alert">{error}</p>}
        {budget != null && <p>Nuevo tope {money(budget)}</p>}
        {!!rows.length && <small>Toca lo que ya tienes para dejarlo fuera.</small>}
        <div>
          {rows.map((x, i) => (
            <div key={i}>
              <Chip
                className="ingredient"
                aria-pressed={!omit.includes(i)}
                onClick={() => skip(omit.includes(i) ? omit.filter((k) => k !== i) : [...omit, i])}
              >
                <span className="check">{!omit.includes(i) && <Check size={15} />}</span>
                <span>
                  {x.quantity} {x.unit} {x.name}
                  {x.lowSodiumSwap && prefs.careAboutSodium && <small>Alternativa: {x.lowSodiumSwap}</small>}
                </span>
              </Chip>
            </div>
          ))}
        </div>
      </div>
      <Button
        variant="primary"
        disabled={invalid || !selected.length}
        onClick={async () => {
          const g = { id: crypto.randomUUID(), name: 'Receta', items: selected, store: prefs.preferredStore };
          let nextBook = book;
          for (const it of selected) {
            nextBook = upsertPriceBookFromItem(nextBook, {
              ...it,
              store: it.store ?? prefs.preferredStore,
            }).book;
          }
          if (
            await save({
              list: {
                ...list,
                budgetCop: budget ?? list.budgetCop,
                items: mergeGroupsIntoShoppingList(list.items, [g], nextBook),
              },
              book: nextBook,
            })
          )
            close();
        }}
      >
        Añadir a la lista
      </Button>
    </>
  );
}
