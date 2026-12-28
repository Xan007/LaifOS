import { useState } from 'react';
import { Counter } from './Groups';
import { Scanner } from './Scanner';
import {
  aisles, classifySodium, getEffectivePrice, mergeGroupsIntoShoppingList, recordPrice,
  type ShoppingItem, type PriceBookEntry,
} from '@laifos/core';
import { Button, Input } from './Controls';
import { ProductMoreDetails } from './ProductMoreDetails';
import { ProductPhotoField } from './ProductPhotoField';
import { useCurrency } from './currency';
import { labels, type Controls } from './types';

export const storeName = { exito: 'Éxito', ara: 'Ara', fruver: 'Fruver', d1: 'D1', otro: 'Otro' };

export const hundred = (p: PriceBookEntry, money: (n: number) => string) => {
  const v = getEffectivePrice(p).pricePer100Unit;
  return v == null ? '' : money(v) + ' por 100 ' + (['g', 'kg'].includes(p.unit) ? 'g' : 'ml');
};

export function ProductQuickSheet({
  row, vault, prefs, data: { list, book },
  product: p, save, compare, close,
}: Controls & {
  row?: ShoppingItem;
  product: PriceBookEntry;
  compare?: (p: PriceBookEntry) => void;
  close: () => void;
}) {
  const fx = useCurrency();
  const [editing] = useState(fx);
  const { money } = editing;

  const originalStore =
    row?.confirmedPriceCop ??
    (row?.priceSource === 'store' ? row.estimatedPriceCop : undefined) ??
    p.confirmedStorePriceCop;
  const originalWeb =
    p.onlinePriceCop ?? (row?.priceSource !== 'store' ? row?.estimatedPriceCop : undefined);
  const initialPrimary = originalStore ?? originalWeb;

  const [scanning, scan] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [source, review] = useState(p);
  const [name, rename] = useState(row?.name ?? p.name);
  const [quantity, count] = useState(row?.quantity ?? 1);
  const [aisle, setAisle] = useState(row?.aisle ?? p.aisle);
  const [note, setNote] = useState(row?.note ?? '');
  const [primaryPrice, setPrimaryPrice] = useState(editing.formattedInput(initialPrimary));
  const [web, setWeb] = useState(editing.formattedInput(originalWeb));
  const [sodium, setSodium] = useState(String(p.nutrition?.sodiumMgPer100g ?? ''));
  const [size, setSize] = useState(String(p.packageSize ?? row?.packageSize ?? ''));
  const [plu, setPlu] = useState(p.plu ?? row?.plu ?? '');
  const [unit, chooseUnit] = useState(p.unit);
  const [imageUrl, setImageUrl] = useState<string | undefined>(
    row?.imageUrl ?? row?.imageThumbUrl ?? p.imageUrl ?? p.imageThumbUrl,
  );
  const n = source.nutrition ?? row?.nutrition;

  if (scanning) {
    return (
      <>
        <Button onClick={() => scan(false)}>Volver al producto</Button>
        <Scanner
          vault={vault} prefs={prefs} data={{ list, book, groups: [] }} save={save} initial={source}
          show={(hit) => {
            review({
              ...source,
              ean: hit.ean ?? source.ean,
              imageUrl: hit.imageUrl ?? source.imageUrl,
              imageThumbUrl: hit.imageThumbUrl ?? source.imageThumbUrl,
              nutrition: hit.nutrition,
            });
            if (hit.imageUrl || hit.imageThumbUrl) {
              setImageUrl(hit.imageUrl ?? hit.imageThumbUrl);
            }
            setSodium(String(hit.nutrition?.sodiumMgPer100g ?? ''));
            scan(false);
          }}
        />
      </>
    );
  }

  const parsedPrimary = editing.parse(primaryPrice, initialPrimary);
  const parsedWeb = editing.parse(web, originalWeb);
  const mg = sodium ? Number(sodium.replace(',', '.')) : undefined;
  const verdict = classifySodium(mg, n?.sodiumMgPerServing);

  const canSave =
    (!primaryPrice.trim() || parsedPrimary != null) &&
    (!web.trim() || parsedWeb != null) &&
    quantity > 0 &&
    Boolean(name.trim()) &&
    (!size.trim() || Number(size.replace(',', '.')) > 0) &&
    (mg == null || (Number.isFinite(mg) && mg >= 0));

  async function handleSave() {
    if (!canSave) return;
    const primaryChanged = parsedPrimary !== initialPrimary;
    const webChanged = parsedWeb !== originalWeb;
    const targetSource: 'store' | 'web' =
      originalStore != null || row?.priceSource === 'store' ? 'store' : 'web';

    let nextEntry = source;
    if (webChanged && parsedWeb != null) {
      nextEntry = recordPrice(nextEntry, parsedWeb, 'web');
    }
    if (primaryChanged && parsedPrimary != null) {
      nextEntry = recordPrice(nextEntry, parsedPrimary, targetSource);
    }

    const resolvedPhoto = imageUrl?.trim() || undefined;
    const entry: PriceBookEntry = {
      ...nextEntry,
      name: name.trim(),
      aisle,
      unit,
      plu: plu.trim() || undefined,
      imageUrl: resolvedPhoto,
      imageThumbUrl: resolvedPhoto,
      listPriceCop: row?.listPriceCop ?? source.listPriceCop,
      packageSize: size.trim() ? Number(size.replace(',', '.')) : undefined,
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
    const cleanedNote = note.trim() || undefined;
    const nextBook = [entry, ...book.filter((x) => x.id !== p.id)];
    const nextItems = row
      ? list.items.map((x) =>
          x.id === row.id || x.priceBookId === entry.id
            ? {
                ...x,
                priceBookId: entry.id,
                name: entry.name,
                aisle,
                ean: entry.ean,
                plu: entry.plu,
                imageUrl: resolvedPhoto,
                imageThumbUrl: resolvedPhoto,
                packageSize: entry.packageSize,
                quantity: x.id === row.id ? quantity : x.quantity,
                unit: entry.packageSize ? 'paq' : entry.unit,
                note: x.id === row.id ? cleanedNote : x.note,
                nutrition: entry.nutrition,
                estimatedPriceCop: parsedPrimary ?? effective.priceCop ?? x.estimatedPriceCop,
                priceSource: parsedPrimary != null ? targetSource : effective.source,
                confirmedPriceCop:
                  targetSource === 'store' && parsedPrimary != null
                    ? parsedPrimary
                    : entry.confirmedStorePriceCop,
              }
            : x,
        )
      : mergeGroupsIntoShoppingList(
          list.items,
          [
            {
              id: crypto.randomUUID(),
              name: 'Lista',
              store: entry.store,
              items: [
                {
                  priceBookId: entry.id,
                  name: entry.name,
                  brand: entry.brand,
                  ean: entry.ean,
                  plu: entry.plu,
                  aisle,
                  quantity,
                  unit: entry.packageSize ? 'paq' : entry.unit,
                  packageSize: entry.packageSize,
                  store: entry.store,
                  note: cleanedNote,
                  imageUrl: resolvedPhoto,
                  imageThumbUrl: resolvedPhoto,
                  estimatedPriceCop: parsedPrimary ?? effective.priceCop,
                },
              ],
            },
          ],
          nextBook,
        );
    const ok = await save({ book: nextBook, list: { ...list, items: nextItems } });
    if (ok) close();
  }

  return (
    <>
      <div className="fields">
        <ProductPhotoField name={name} value={imageUrl} onChange={setImageUrl} />

        {/* Field 1: Product name */}
        <label>
          Nombre del producto
          <Input
            placeholder="Ej. Pechuga de pollo"
            value={name}
            maxLength={160}
            onChange={(e) => rename(e.target.value)}
          />
        </label>

        {/* Field 2: Quantity + Estimated price in one balanced row */}
        <div className="product-qty-price">
          <div className="product-qty-col">
            <span className="field-label">Cantidad</span>
            <Counter value={quantity} change={count} name={name} />
          </div>
          <label className="product-price-col">
            Precio estimado ({editing.code})
            <div className="currency-input-wrap">
              <span className="currency-prefix" aria-hidden="true">
                {editing.symbol}
              </span>
              <Input
                inputMode="numeric"
                placeholder="Ej. 8.500"
                maxLength={16}
                value={primaryPrice}
                onChange={(e) => setPrimaryPrice(editing.formatDraft(e.target.value))}
              />
            </div>
          </label>
        </div>

        {/* Field 3: Aisle chips */}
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

        {/* Field 4: Short note */}
        <label>
          Nota breve
          <textarea
            rows={2}
            maxLength={160}
            placeholder="Marca, alternativa o tip de compra..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <ProductMoreDetails
          open={moreOpen} onToggle={() => setMoreOpen((v) => !v)}
          name={name} aisle={aisle} unit={unit} chooseUnit={chooseUnit}
          size={size} setSize={setSize} web={web} setWeb={setWeb}
          plu={plu} setPlu={setPlu} sodium={sodium} setSodium={setSodium}
          verdict={verdict} nutrition={n} priceHistory={p.priceHistory}
          currencyCode={editing.code} formatDraft={editing.formatDraft} money={money}
          onScan={() => scan(true)} onCompare={compare ? () => compare(source) : undefined}
        />
      </div>

      <div className="sheet-footer-actions">
        {row &&
          (confirmRemove ? (
            <div className="confirm-inline-group">
              <Button onClick={() => setConfirmRemove(false)}>Cancelar</Button>
              <Button
                className="remove"
                onClick={async () => {
                  if (await save({ list: { ...list, items: list.items.filter((x) => x.id !== row.id) } })) close();
                }}
              >
                Sí, borrar
              </Button>
            </div>
          ) : (
            <Button className="remove" onClick={() => setConfirmRemove(true)}>Borrar</Button>
          ))}
        <Button variant="primary" className="sheet-save-btn" disabled={!canSave} onClick={() => void handleSave()}>
          {row ? 'Guardar' : 'Añadir a la lista'}
        </Button>
      </div>
    </>
  );
}
