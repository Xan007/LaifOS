import { useState } from 'react';
import {
  mergeGroupsIntoShoppingList,
  calculateGroupTotalCop,
  purchaseUnit,
  findPrice,
  same,
  ingredientSchema,
  type ShoppingGroup,
} from '@laifos/core';
import { Plus, Pencil, Minus, X } from 'lucide-react';
import { Button, Input, Switcher } from './Controls';
import { units } from '@laifos/core';
import { useCurrency } from './currency';
import { type Controls } from './types';
import { fromBook, measure, suggestions, normalized, type Line } from './presentation';
export function Groups({
  data: { list, groups, book },
  save,
  edit,
  loaded,
}: Controls & { edit: (g: ShoppingGroup) => void; loaded: (name: string) => void }) {
  const fx = useCurrency();
  const { money } = fx;
  return (
    <>
      <Button variant="primary" onClick={() => edit({ name: '', items: [], id: crypto.randomUUID() })}>
        <Plus size={16} />
        Crear grupo
      </Button>
      {groups.map((g) => (
        <div className="line group-row" key={g.id}>
          <div className="grow">
            {g.name}
            <small>
              {g.items.length === 1 ? '1 producto' : g.items.length + ' productos'}{' '}
              <strong>{money(calculateGroupTotalCop(g, book))}</strong>
            </small>
          </div>
          <Button className="scan" title="Editar grupo" aria-label="Editar" onClick={() => edit(g)}>
            <Pencil size={16} />
          </Button>
          <Button
            className="load-group"
            onClick={async () => {
              if (await save({ list: { ...list, items: mergeGroupsIntoShoppingList(list.items, [g], book) } }))
                loaded(g.name);
            }}
          >
            <Plus size={16} />
            Cargar a la lista
          </Button>
        </div>
      ))}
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
export function GroupEditor({
  data: { groups, book },
  group,
  save,
  close,
  prefs,
}: Controls & { group: ShoppingGroup; close: () => void }) {
  const [name, rename] = useState(group.name),
    [q, query] = useState('');
  const [items, set] = useState(() => group.items.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) })));
  const matches = q.trim() ? suggestions(q, book) : [];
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
  return (
    <>
      <div className="fields">
        <Input placeholder="Nombre del grupo" value={name} maxLength={160} onChange={(e) => rename(e.target.value)} />
        <div className="bar">
          <Input
            placeholder="Agregar producto"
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
        {matches.map((p) => (
          <Button key={p.id} className="book-row" onClick={() => add(fromBook(p))}>
            {p.name}
            <Plus size={16} />
          </Button>
        ))}
        <div>
          {items.map((x, i) => {
            const patch = (changes: Partial<Line>) =>
              set(items.map((row, k) => (i === k ? { ...row, ...changes } : row)));
            return (
              <div key={i} className="group-item">
                <div className="line">
                  <div className="grow">
                    {x.name}
                    <small>{measure(x, book)}</small>
                  </div>
                  <Counter name={x.name} value={x.quantity} change={(quantity) => patch({ quantity })} />
                  <Button
                    className="scan"
                    aria-label={'Quitar ' + x.name}
                    onClick={() => set(items.filter((_, k) => k !== i))}
                  >
                    <X size={15} />
                  </Button>
                </div>
                {!x.priceBookId && (
                  <Switcher
                    label="Unidad"
                    current={x.unit}
                    options={units.options}
                    select={(unit) => patch({ unit })}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <Button
        variant="primary"
        disabled={!items.length || !name.trim() || items.some((x) => !x.quantity)}
        onClick={async () => {
          const g = { ...group, name: name.trim(), items, store: group.store ?? prefs.preferredStore };
          if (await save({ groups: [g, ...groups.filter((a) => a.id !== g.id)] })) close();
        }}
      >
        Guardar grupo
      </Button>
    </>
  );
}
