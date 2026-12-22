import { useEffect, useState } from 'react';
import {
  aisles,
  priceBookSchema,
  getEffectivePrice,
  mergeGroupsIntoShoppingList,
  recordPrice,
  findPrice,
  type PriceBookEntry,
} from '@laifos/core';
import { Button, Input, Chip, Measure } from './Controls';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { hundred, storeName } from './Product';
import { market } from './market';
import { useCurrency } from './currency';
import { labels, type Controls } from './types';
type Hit = {
  name: string;
  ean?: string;
  priceCop: number;
  brand?: string;
  url?: string;
  imageUrl?: string;
  unitPriceLabel?: string;
  reported?: boolean;
  fetchedAt?: string;
};
type Props = Controls & { close: () => void; show: (p: PriceBookEntry) => void; add?: boolean; initial?: string };
export function Catalog({ data: { list, book }, prefs, save, vault, close, show, add, initial }: Props) {
  const fx = useCurrency();
  const { money } = fx;
  const [q, query] = useState(initial ?? ''),
    [qty, count] = useState('1'),
    [unit, setUnit] = useState<PriceBookEntry['unit']>('und'),
    [aisle, setAisle] = useState<PriceBookEntry['aisle']>('otros');
  const [hits, result] = useState<Hit[]>([]),
    [message, say] = useState('');
  const filtered = book.filter(
    (p) => p.name.toLowerCase().includes(q.trim().toLowerCase()) || (p.ean && p.ean === q),
  );
  async function search() {
    say('Buscando…');
    result([]);
    try {
      const r = await market<Hit>(vault, 'exito/search?q=' + encodeURIComponent(q));
      result(r.items);
      say(r.reason ?? (r.items.length ? '' : 'Sin resultados. Puedes registrarlo a mano.'));
    } catch {
      say('Éxito no está disponible. Puedes registrarlo a mano.');
    }
  }
  useEffect(() => {
    if (initial) void search();
  }, []);
  async function put(p?: PriceBookEntry) {
    const x = {
      name: p?.name ?? q.trim(),
      quantity: Number(qty.replace(',', '.')),
      aisle: p?.aisle ?? aisle,
      unit: p?.unit ?? unit,
      store: p?.store ?? prefs.preferredStore,
      priceBookId: p?.id,
    };
    if (!(x.quantity > 0 && x.quantity <= 100000)) {
      say('Revisa la cantidad.');
      return;
    }
    const found =
      p ??
      findPrice(x, book) ??
      book.find((i) => i.name.toLowerCase() === x.name.toLowerCase() && i.store === x.store);
    const next = found ? [found, ...book.filter((i) => i.id !== found.id)] : book;
    if (!add) {
      if (found) {
        if (p && (await save({ book: next }))) {
          say('Guardado en tu libro');
          result([]);
          query('');
        } else show(found);
      } else show(priceBookSchema.parse({ ...x, id: crypto.randomUUID() }));
      return;
    }
    const items = mergeGroupsIntoShoppingList(
      list.items,
      [{ name: 'Lista', id: crypto.randomUUID(), items: [{ ...x, priceBookId: found?.id }] }],
      next,
    );
    if (await save({ list: { ...list, items }, book: next })) close();
  }
  return (
    <>
      <div className={add ? 'fields' : 'catalog'}>
        <div className="search-row">
          <div className="search-box">
            <Search size={17} />
            <Input
              placeholder="Producto o EAN"
              maxLength={160}
              value={q}
              onChange={(e) => {
                query(e.target.value);
                result([]);
                say('');
              }}
            />
            <Button disabled={!q.trim()} onClick={search}>
              Buscar en Éxito
            </Button>
          </div>
          {!add && (
            <Button variant="primary" aria-label="Registrar producto" disabled={!q.trim()} onClick={() => put()}>
              <Plus size={16} />
              Registrar
            </Button>
          )}
        </div>
        {add && (
          <>
            <Measure label="Cantidad" value={qty} change={count} unit={unit} choose={setUnit} />
            <div>
              <h3>Pasillo</h3>
              <div className="aisles">
                {aisles.options.map((a) => (
                  <Chip key={a} aria-pressed={aisle === a} onClick={() => setAisle(a)}>
                    {labels[a]}
                  </Chip>
                ))}
              </div>
            </div>

            {!!filtered.length && <h3>Libro de precios</h3>}
          </>
        )}
        <div>
          {filtered.map((p) => (
            <Button key={p.id} className="book-row" onClick={() => (add ? put(p) : show(p))}>
              <span className="grow">
                {p.name}
                <span className="meta">
                  <span>{storeName[p.store]}</span>
                  <span>{money(getEffectivePrice(p).priceCop)}</span>
                  <span>{hundred(p, money)}</span>
                </span>
              </span>
              {add ? (
                <span className="quick-add">
                  <Plus size={15} />
                  Agregar
                </span>
              ) : (
                <ChevronRight size={17} aria-label="Ver ficha" />
              )}
            </Button>
          ))}
          <p role="status">{message}</p>
          {hits.map((h, i) => {
            const size = h.name.match(/(\d+(?:[.,]\d+)?)\s*(kg|ml|g|l)\b/i);
            const base = priceBookSchema.safeParse({
              name: h.name,
              id: crypto.randomUUID(),
              brand: h.brand,
              ean: h.ean,
              exitoUrl: h.url,
              imageUrl: h.imageUrl,
              packageSize: size ? Number(size[1].replace(',', '.')) : undefined,
              unit: size?.[2].toLowerCase(),
              aisle,
            });
            if (!base.success) return null;
            const existing = book.find((p) => p.store === 'exito' && (h.ean ? p.ean === h.ean : p.name === h.name));
            const p = recordPrice(existing ?? base.data, h.priceCop, 'web', h.fetchedAt);
            return (
              <div className="line" key={i}>
                {h.imageUrl && <img width="44" alt="" referrerPolicy="no-referrer" src={h.imageUrl} />}
                <div className="grow">
                  {p.name}
                  <small>
                    {h.ean} {money(h.priceCop)} {hundred(p, money)} {h.reported ? 'Reporte externo' : ''}
                  </small>
                </div>
                <Button onClick={() => put(p)}>{add ? 'Agregar' : 'Guardar'}</Button>
              </div>
            );
          })}
        </div>
      </div>{' '}
      {add && (
        <Button variant="primary" disabled={!q.trim() || !(Number(qty.replace(',', '.')) > 0)} onClick={() => put()}>
          Añadir a la lista
        </Button>
      )}
    </>
  );
}
