import { useState } from 'react';
import { SearchCheck, ChevronRight } from 'lucide-react';
import {
  findPrice,
  priceBookSchema,
  upsertPriceBookFromItem,
  type PriceBookEntry,
  type ShoppingItem,
} from '@laifos/core';
import { Button } from './Controls';
import { market } from './market';
import { verdicts, type Controls } from './types';

type NutritionHit = {
  ean?: string;
  name?: string;
  brand?: string;
  imageUrl?: string;
  nutrition: PriceBookEntry['nutrition'];
};

export function NutritionScanSheet({
  data: { list, book },
  vault,
  save,
  show,
}: Controls & { show: (p: PriceBookEntry) => void }) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [summary, setSummary] = useState('');

  const missingCount = list.items.filter((x) => !x.nutrition).length;

  async function scanAll() {
    if (!list.items.length || running) return;
    setRunning(true);
    setSummary('');
    let nextBook = [...book];
    const nextItems: ShoppingItem[] = [...list.items];
    let matched = 0;
    let failed = 0;

    const targets = nextItems
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => !item.nutrition);

    for (let k = 0; k < targets.length; k++) {
      const { item, idx } = targets[k]!;
      setProgress(`Revisando ${k + 1} de ${targets.length}: ${item.name}…`);
      try {
        const path = item.ean
          ? 'nutrition?ean=' + encodeURIComponent(item.ean)
          : 'nutrition?q=' + encodeURIComponent(item.name);
        const res = await market<NutritionHit>(vault, path);
        const hit = res.items[0];
        if (hit?.nutrition) {
          matched++;
          const upserted = upsertPriceBookFromItem(nextBook, {
            ...item,
            ean: hit.ean ?? item.ean,
            brand: hit.brand ?? item.brand,
            nutrition: hit.nutrition,
          });
          nextBook = upserted.book;
          nextItems[idx] = {
            ...item,
            ean: hit.ean ?? item.ean,
            brand: hit.brand ?? item.brand,
            priceBookId: upserted.entry?.id ?? item.priceBookId,
            nutrition: hit.nutrition,
          };
        }
      } catch {
        failed++;
      }
    }

    if (matched > 0) {
      await save({ list: { ...list, items: nextItems }, book: nextBook });
    }
    setProgress('');
    setRunning(false);
    setSummary(
      targets.length === 0
        ? 'Todos los productos de tu lista ya tienen ficha nutricional.'
        : `Revisados ${targets.length}: ${matched} encontrados en Open Food Facts${failed ? `, ${failed} sin respuesta` : ''}.`,
    );
  }

  return (
    <>
      <div className="fields">
        <p className="empty-list" style={{ padding: 0 }}>
          Consulta Open Food Facts por código EAN o nombre para revisar sodio, azúcares y grado NOVA de toda tu lista.
        </p>

        {progress && <p role="status">{progress}</p>}
        {summary && <p role="status">{summary}</p>}

        <div>
          {list.items.map((x) => {
            const v = x.nutrition?.healthVerdict ?? 'unknown';
            const cached = findPrice(x, book);
            return (
              <Button
                key={x.id}
                className="book-row compact"
                onClick={() =>
                  show(
                    cached ??
                      priceBookSchema.parse({
                        ...x,
                        id: crypto.randomUUID(),
                      }),
                  )
                }
              >
                <span className="grow">
                  {x.name}
                  <span className="meta">
                    {x.nutrition?.sodiumMgPer100g != null ? (
                      <span>{x.nutrition.sodiumMgPer100g} mg sodio/100g</span>
                    ) : (
                      <span>Sin revisar</span>
                    )}
                    {v !== 'unknown' && <span className={'sodium ' + v}>{verdicts[v]}</span>}
                  </span>
                </span>
                <ChevronRight size={16} />
              </Button>
            );
          })}
        </div>
      </div>

      <Button variant="primary" disabled={running || !list.items.length} onClick={() => void scanAll()}>
        <SearchCheck size={16} />
        {running
          ? 'Revisando…'
          : missingCount > 0
            ? `Escanear ${missingCount} pendientes con Open Food Facts`
            : 'Toda tu lista ya fue revisada'}
      </Button>
    </>
  );
}
