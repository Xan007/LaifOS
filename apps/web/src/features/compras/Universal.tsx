import { useState } from 'react';
import { Camera, ChefHat, Plus, ArrowUpRight } from 'lucide-react';
import {
  mergeGroupsIntoShoppingList,
  getEffectivePrice,
  parseRecipeOrPromptToShoppingItems,
  type PriceBookEntry,
} from '@laifos/core';
import { useBackHandler } from '../../lib/navigation-history';
import { Button } from './Controls';
import { fromBook, measure, suggestions, normalized } from './presentation';
import { useCurrency } from './currency';
import { type Controls } from './types';
export function Universal({
  data: { list, book },
  save,
  prefs,
  text,
  set,
  open,
}: Controls & { text: string; set: (s: string) => void; open: (s: string) => void }) {
  const fx = useCurrency();
  const { money } = fx;
  const [focused, focus] = useState(false);
  const q = text.trim();
  const recipe =
    /[\n;,]|\b(mercado|receta|presupuesto|semana|prepara|quiero|necesito|comprar)\b/i.test(text) ||
    q.length > 42 ||
    q.split(/\s+/).length > 5;
  const hits = suggestions(q, book);
  const visible = focused && !!q && !recipe;
  useBackHandler(visible, () => focus(false));
  async function add(p?: PriceBookEntry) {
    const found = p ?? hits.find((x) => normalized(x.name) === normalized(q) || x.ean === q);
    const x = found ? fromBook(found) : parseRecipeOrPromptToShoppingItems(q)[0];
    if (!x || x.quantity <= 0 || x.quantity > 100000) {
      open('Receta / IA');
      return;
    }
    const items = mergeGroupsIntoShoppingList(
      list.items,
      [{ id: crypto.randomUUID(), name: 'Lista', items: [x], store: prefs.preferredStore }],
      book,
    );
    if (await save({ list: { ...list, items } })) set('');
  }
  return (
    <div
      className="universal"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focus(false);
      }}
    >
      <textarea
        aria-label="Agregar a compras"
        rows={1}
        placeholder="Agrega algo, pega una receta o escribe qué quieres comprar..."
        maxLength={4000}
        value={text}
        onFocus={() => focus(true)}
        onClick={() => focus(true)}
        onChange={(e) => {
          set(e.target.value);
          focus(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            focus(false);
            e.currentTarget.blur();
          }
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (q) recipe ? open('Receta / IA') : void add();
          }
        }}
      />
      <Button title="Escanear código o etiqueta" aria-label="Cámara" onClick={() => open('Cámara')}>
        <Camera size={19} />
      </Button>
      <Button
        className={recipe ? 'order' : ''}
        title="Receta o presupuesto con IA"
        aria-label={recipe ? 'Ordenar con IA' : 'Receta / IA'}
        onClick={() => open('Receta / IA')}
      >
        {recipe ? 'Ordenar con IA' : <ChefHat size={19} />}
      </Button>
      {visible && (
        <div className="suggestions" onMouseDown={(e) => e.preventDefault()}>
          {hits.map((p) => (
            <Button key={p.id} onClick={() => add(p)}>
              <span>
                {p.name}
                <small>{measure(fromBook(p), book)}</small>
              </span>
              {money(getEffectivePrice(p).priceCop)}
            </Button>
          ))}
          {!hits.some((p) => normalized(p.name) === normalized(q)) && (
            <Button onClick={() => add()}>
              <span>Agregar «{q}»</span>
              <Plus size={16} />
            </Button>
          )}
          <Button onClick={() => open('Buscar en Éxito')}>
            Buscar en Éxito
            <ArrowUpRight size={15} />
          </Button>
        </div>
      )}
    </div>
  );
}
