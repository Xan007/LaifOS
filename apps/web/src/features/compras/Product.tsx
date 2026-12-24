import { useState } from 'react';
import { Counter } from './Groups';
import { Scanner } from './Scanner';
import {
  aisles,
  classifySodium,
  type ShoppingItem,
  getEffectivePrice,
  recordPrice,
  type PriceBookEntry,
} from '@laifos/core';
import { Button, Input, Measure } from './Controls';
import { useCurrency } from './currency';
import { allowedUnitsForItem } from './presentation';
import { labels, verdicts, type Controls } from './types';
export const storeName = { exito: 'Éxito', ara: 'Ara', fruver: 'Fruver', d1: 'D1', otro: 'Otro' };
export const hundred = (p: PriceBookEntry, money: (n: number) => string) => {
  const v = getEffectivePrice(p).pricePer100Unit;
  return v == null ? '' : money(v) + ' por 100 ' + (['g', 'kg'].includes(p.unit) ? 'g' : 'ml');
};

export function ProductQuickSheet({
  row,
  vault,
  prefs,
  data: { list, book },
  product: p,
  save,
  compare,
  close,
}: Controls & { row?: ShoppingItem; product: PriceBookEntry; compare?: (p: PriceBookEntry) => void; close: () => void }) {
  const fx = useCurrency();
  const [editing] = useState(fx);
  const { money } = editing;
  const originalPrice =
    row?.confirmedPriceCop ??
    (row?.priceSource === 'store' ? row.estimatedPriceCop : undefined) ??
    p.confirmedStorePriceCop;
  const originalWeb =
    p.onlinePriceCop ?? (row?.priceSource !== 'store' ? row?.estimatedPriceCop : undefined);
  const [scanning, scan] = useState(false),
    [source, review] = useState(p);
  const [name, rename] = useState(row?.name ?? p.name),
    [quantity, count] = useState(row?.quantity ?? 1),
    [aisle, setAisle] = useState(row?.aisle ?? p.aisle);
  const [web, setWeb] = useState(editing.input(originalWeb));
  const [sodium, set] = useState(String(p.nutrition?.sodiumMgPer100g ?? '')),
    [price, change] = useState(editing.input(originalPrice)),
    [size, pack] = useState(String(p.packageSize ?? row?.packageSize ?? '')),
    [plu, setPlu] = useState(p.plu ?? row?.plu ?? ''),
    [unit, choose] = useState(p.unit);
  const n = source.nutrition ?? row?.nutrition;
  if (scanning)
    return (
      <>
        <Button onClick={() => scan(false)}>Volver a la ficha</Button>
        <Scanner
          vault={vault}
          prefs={prefs}
          data={{ list, book, groups: [] }}
          save={save}
          initial={source}
          show={(hit) => {
            review({ ...source, ean: hit.ean ?? source.ean, nutrition: hit.nutrition });
            set(String(hit.nutrition?.sodiumMgPer100g ?? ''));
            scan(false);
          }}
        />
      </>
    );
  const storeValue = editing.parse(price, originalPrice),
    webValue = editing.parse(web, originalWeb);
  const mg = sodium ? Number(sodium.replace(',', '.')) : undefined;
  const verdict = classifySodium(mg, n?.sodiumMgPerServing);
  return (
    <>
      <div className="fields">
        <div>
          {row ? (
            <>
              <Input
                placeholder="Nombre del producto"
                value={name}
                maxLength={160}
                onChange={(e) => rename(e.target.value)}
              />
              <div className="line">
                <span>{size ? 'Paquetes de ' + size + ' ' + unit : 'Cantidad (' + unit + ')'}</span>
                <Counter value={quantity} change={count} name={name} />
              </div>
            </>
          ) : (
            <h3 className="product-title">{p.name}</h3>
          )}
          <div className="meta">
            <span>{storeName[p.store]}</span>
            {(plu || source.plu) && <span>PLU {plu || source.plu}</span>}
            {source.ean && <span>EAN {source.ean}</span>}
            {((row?.listPriceCop ?? p.listPriceCop) ?? 0) > (originalPrice ?? originalWeb ?? 0) && (
              <span>Lista {money(row?.listPriceCop ?? p.listPriceCop)}</span>
            )}
            <span>{hundred(p, money)}</span>
          </div>
        </div>
        <div className="price-pair">
          <label>
            Precio de tienda ({editing.code})
            <Input
              inputMode="decimal"
              placeholder={editing.code}
              value={price}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <label>
            Precio web ({editing.code})
            <Input
              placeholder={editing.code}
              inputMode="decimal"
              maxLength={16}
              value={web}
              onChange={(e) => setWeb(e.target.value)}
            />
          </label>
        </div>
        <Measure
          label="Tamaño del paquete (opcional)"
          placeholder="Ej. 500"
          value={size}
          change={pack}
          unit={unit}
          choose={choose}
          options={allowedUnitsForItem({ name, aisle, unit })}
        />
        <label>
          PLU (opcional)
          <Input
            placeholder="Ej. 123456"
            inputMode="numeric"
            maxLength={32}
            value={plu}
            onChange={(e) => setPlu(e.target.value)}
          />
        </label>
        <div>
          <h3>Pasillo</h3>
          <div className="aisles">
            {aisles.options.map((a) => (
              <Button key={a} aria-pressed={a === aisle} onClick={() => setAisle(a)}>
                {labels[a]}
              </Button>
            ))}
          </div>
        </div>
        {!!p.priceHistory.length && (
          <section>
            <h3>Historial de precios</h3>
            {[...p.priceHistory].reverse().map((x, i) => (
              <div className="history-line" key={i}>
                <time>
                  {new Date(x.date).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}
                </time>
                <span>{x.source === 'store' ? 'Tienda' : 'Web'}</span>
                <strong>{money(x.priceCop)}</strong>
              </div>
            ))}
          </section>
        )}
        <section>
          <h3>
            Nutrición {verdict !== 'unknown' && <span className={'sodium ' + verdict}>{verdicts[verdict]}</span>}
          </h3>
          <label>
            Sodio en mg por 100 g
            <Input inputMode="decimal" placeholder="Sin datos" value={sodium} onChange={(e) => set(e.target.value)} />
          </label>
          <div className="bar">
            <Button className="review" onClick={() => scan(true)}>
              Escanear / Revisar sodio
            </Button>
            {compare && (
              <Button className="review" onClick={() => compare(source)}>
                Comparar con otro
              </Button>
            )}
          </div>
          <dl>
            {(
              [
                ['Sodio por porción', n?.sodiumMgPerServing, 'mg'],
                ['Azúcares por 100 g', n?.sugarsGPer100g, 'g'],
                ['Grasa saturada por 100 g', n?.saturatedFatGPer100g, 'g'],
                ['Grupo NOVA', n?.novaGroup],
                ['Nutri-Score', n?.nutriScore?.toUpperCase()],
              ] as const
            ).map(
              ([label, v, u]) =>
                v != null && (
                  <div className="line" key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {v} {u}
                    </dd>
                  </div>
                ),
            )}
          </dl>
          {n?.ingredients && <small>{n.ingredients}</small>}
        </section>
        {row && (
          <Button
            className="remove"
            onClick={async () => {
              if (await save({ list: { ...list, items: list.items.filter((x) => x.id !== row.id) } })) close();
            }}
          >
            Quitar de la lista
          </Button>
        )}
      </div>
      <Button
        variant="primary"
        disabled={
          (!!price && storeValue == null) ||
          (!!web && webValue == null) ||
          !quantity ||
          !name.trim() ||
          (!!size && !(Number(size.replace(',', '.')) > 0)) ||
          (mg != null && (!Number.isFinite(mg) || mg < 0))
        }
        onClick={async () => {
          const withWeb =
            webValue != null && webValue !== source.onlinePriceCop ? recordPrice(source, webValue, 'web') : source;
          const entry: PriceBookEntry = {
            ...(storeValue != null && storeValue !== source.confirmedStorePriceCop
              ? recordPrice(withWeb, storeValue, 'store')
              : withWeb),
            name: name.trim(),
            aisle,
            unit,
            plu: plu.trim() || undefined,
            listPriceCop: row?.listPriceCop ?? source.listPriceCop,
            packageSize: size ? Number(size.replace(',', '.')) : undefined,
            nutrition:
              mg === n?.sodiumMgPer100g
                ? n
                : {
                    ...n,
                    sodiumMgPer100g: mg,
                    healthVerdict: verdict,
                    source: 'manual',
                    updatedAt: new Date().toISOString(),
                  },
          };
          const effective = getEffectivePrice(entry);
          if (
            await save({
              book: [entry, ...book.filter((x) => x.id !== p.id)],
              list: {
                ...list,
                items: list.items.map((x) =>
                  x.id === row?.id || x.priceBookId === entry.id
                    ? {
                        ...x,
                        priceBookId: entry.id,
                        name: entry.name,
                        aisle,
                        ean: entry.ean,
                        plu: entry.plu,
                        packageSize: entry.packageSize,
                        quantity: x.id === row?.id ? quantity : x.quantity,
                        unit: entry.packageSize ? 'paq' : entry.unit,
                        nutrition: entry.nutrition,
                        estimatedPriceCop: effective.priceCop ?? x.estimatedPriceCop,
                        priceSource: effective.source,
                        confirmedPriceCop: entry.confirmedStorePriceCop,
                      }
                    : x,
                ),
              },
            })
          )
            close();
        }}
      >
        {row ? 'Guardar cambios' : 'Guardar en mi libro'}
      </Button>
    </>
  );
}
