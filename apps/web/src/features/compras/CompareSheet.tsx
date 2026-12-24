import { useRef, useState } from 'react';
import { Camera, Plus, Search, X, ChevronDown } from 'lucide-react';
import {
  evaluateProductComparison,
  getEffectivePrice,
  mergeGroupsIntoShoppingList,
  upsertPriceBookFromItem,
  type CompareCandidate,
  type CompareUnit,
  type PriceBookEntry,
} from '@laifos/core';
import { Button, Input, Switcher } from './Controls';
import { CompareVerdict } from './CompareVerdict';
import { COMPARE_PHOTO_PROMPT, extractCompareFromPhoto } from './ask';
import { market } from './market';
import { allowedUnitsForItem, fromBook, normalized } from './presentation';
import type { Controls } from './types';

type Draft = {
  id: string;
  label: string;
  price: string;
  listPrice: string;
  quantity: string;
  unit: CompareUnit;
  sodium: string;
  protein: string;
  sugars: string;
  ean?: string;
  priceBookId?: string;
  aisle?: PriceBookEntry['aisle'];
  store?: PriceBookEntry['store'];
  showNutrition: boolean;
};

type OffHit = {
  ean?: string;
  name?: string;
  nutrition?: {
    sodiumMgPer100g?: number;
    sugarsGPer100g?: number;
    novaGroup?: 1 | 2 | 3 | 4;
  };
};

function draftFromBook(p?: PriceBookEntry): Draft {
  if (!p) {
    return {
      id: crypto.randomUUID(),
      label: '',
      price: '',
      listPrice: '',
      quantity: '',
      unit: 'g',
      sodium: '',
      protein: '',
      sugars: '',
      showNutrition: false,
    };
  }
  const eff = getEffectivePrice(p);
  return {
    id: crypto.randomUUID(),
    label: p.name,
    price: eff.priceCop != null ? String(eff.priceCop) : '',
    listPrice: p.listPriceCop != null ? String(p.listPriceCop) : '',
    quantity: p.packageSize != null ? String(p.packageSize) : '1',
    unit: p.unit,
    sodium: p.nutrition?.sodiumMgPer100g != null ? String(p.nutrition.sodiumMgPer100g) : '',
    protein: '',
    sugars: p.nutrition?.sugarsGPer100g != null ? String(p.nutrition.sugarsGPer100g) : '',
    ean: p.ean,
    priceBookId: p.id,
    aisle: p.aisle,
    store: p.store,
    showNutrition: p.nutrition?.sodiumMgPer100g != null,
  };
}

const numVal = (s: string) => {
  const n = Number(s.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function CompareSheet({
  data: { list, book },
  prefs,
  vault,
  save,
  initialA,
  picked,
}: Controls & { initialA?: PriceBookEntry; picked: (name: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const first = draftFromBook(initialA);
    const second = draftFromBook();
    return [first, second];
  });
  const [activeAutocomplete, setActiveAutocomplete] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  function applyDemoPreset(kind: 'winner' | 'tradeoff' | 'calm') {
    if (kind === 'winner') {
      const ref = book[0];
      setDrafts([
        draftFromBook(ref),
        {
          ...draftFromBook(),
          label: 'Pechuga bandeja familiar',
          price: '23900',
          quantity: '1',
          unit: 'kg',
          aisle: 'proteinas',
          sodium: '68',
          protein: '22',
          showNutrition: true,
        },
      ]);
    } else if (kind === 'tradeoff') {
      setDrafts([
        {
          ...draftFromBook(),
          label: 'Queso económico',
          price: '10500',
          quantity: '250',
          unit: 'g',
          aisle: 'lacteos',
          sodium: '460',
          protein: '18',
          showNutrition: true,
        },
        {
          ...draftFromBook(),
          label: 'Queso fresco bajo sodio',
          price: '12200',
          quantity: '250',
          unit: 'g',
          aisle: 'lacteos',
          sodium: '110',
          protein: '19',
          showNutrition: true,
        },
      ]);
    } else {
      setDrafts([
        { ...draftFromBook(), label: 'Arroz A', price: '7100', quantity: '1000', unit: 'g', aisle: 'despensa' },
        { ...draftFromBook(), label: 'Arroz B', price: '7300', quantity: '1000', unit: 'g', aisle: 'despensa' },
      ]);
    }
  }

  async function lookupOffForDraft(d: Draft) {
    const q = d.label.trim();
    if (!q && !d.ean) return;
    setBusy(true);
    setStatus('Buscando tabla nutricional en Open Food Facts…');
    try {
      const path = d.ean ? 'nutrition?ean=' + encodeURIComponent(d.ean) : 'nutrition?q=' + encodeURIComponent(q);
      const r = await market<OffHit>(vault, path);
      const hit = r.items[0];
      if (!hit?.nutrition) {
        setStatus('Sin ficha en Open Food Facts para esa opción.');
      } else {
        updateDraft(d.id, {
          label: d.label || hit.name || '',
          ean: hit.ean ?? d.ean,
          sodium: hit.nutrition.sodiumMgPer100g != null ? String(hit.nutrition.sodiumMgPer100g) : d.sodium,
          sugars: hit.nutrition.sugarsGPer100g != null ? String(hit.nutrition.sugarsGPer100g) : d.sugars,
          showNutrition: true,
        });
        setStatus('Tabla nutricional cargada desde Open Food Facts.');
      }
    } catch {
      setStatus('No se pudo consultar Open Food Facts.');
    } finally {
      setBusy(false);
    }
  }

  async function readPhoto(file?: File) {
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
        canvas.width = image.width * ratio;
        canvas.height = image.height * ratio;
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
        setPhotoPreview(canvas.toDataURL('image/jpeg', 0.88));
        setStatus('Foto lista. Revisa qué se enviará y pulsa extraer datos.');
      } finally {
        image.close();
      }
    } catch {
      setStatus('No pude leer esa imagen.');
    }
  }

  async function analyzePhoto() {
    if (!photoPreview) return;
    setBusy(true);
    setStatus('Leyendo etiquetas con Gemini…');
    try {
      const extracted = await extractCompareFromPhoto(vault, photoPreview);
      if (!extracted.length) {
        setStatus('No se detectaron datos claros en la foto.');
      } else {
        setDrafts((prev) => {
          const next = [...prev];
          extracted.slice(0, 4).forEach((item, idx) => {
            const target = next[idx] ?? draftFromBook();
            next[idx] = {
              ...target,
              label: item.label ?? target.label,
              price: item.priceCop != null ? String(item.priceCop) : target.price,
              quantity: item.quantity != null ? String(item.quantity) : target.quantity,
              unit: item.unit ?? target.unit,
              sodium: item.sodiumMgPer100g != null ? String(item.sodiumMgPer100g) : target.sodium,
              protein: item.proteinGPer100g != null ? String(item.proteinGPer100g) : target.protein,
              sugars: item.sugarsGPer100g != null ? String(item.sugarsGPer100g) : target.sugars,
              showNutrition:
                item.sodiumMgPer100g != null || item.proteinGPer100g != null || target.showNutrition,
            };
          });
          return next;
        });
        setPhotoPreview('');
        setStatus(`Se cargaron ${extracted.length} opciones desde la foto.`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'No se pudo analizar la foto.');
    } finally {
      setBusy(false);
    }
  }

  const candidates: CompareCandidate[] = drafts.flatMap((d) => {
    const priceCop = numVal(d.price);
    const quantity = numVal(d.quantity);
    if (!priceCop || !quantity) return [];
    const sodium = numVal(d.sodium);
    const protein = numVal(d.protein);
    const sugars = numVal(d.sugars);
    return [
      {
        id: d.id,
        label: d.label.trim() || undefined,
        priceCop: Math.round(priceCop),
        listPriceCop: numVal(d.listPrice) ? Math.round(numVal(d.listPrice)!) : undefined,
        quantity,
        unit: d.unit,
        aisle: d.aisle,
        priceBookId: d.priceBookId,
        ean: d.ean,
        store: d.store ?? prefs.preferredStore,
        nutrition:
          sodium != null || protein != null || sugars != null
            ? { sodiumMgPer100g: sodium, proteinGPer100g: protein, sugarsGPer100g: sugars }
            : undefined,
      },
    ];
  });

  const evaluation = evaluateProductComparison(candidates, book, prefs);

  async function pickWinner(winnerId: string) {
    const chosen = drafts.find((d) => d.id === winnerId);
    const priceCop = chosen ? numVal(chosen.price) : undefined;
    const qty = chosen ? numVal(chosen.quantity) : undefined;
    if (!chosen || !priceCop || !qty) return;

    const winnerName = chosen.label.trim() || `Opción ${String.fromCharCode(65 + drafts.indexOf(chosen))}`;
    let nextBook = [...book];

    // Silently cache all named options (preserving confirmed store prices)
    for (const d of drafts) {
      const p = numVal(d.price);
      const q = numVal(d.quantity);
      if (!d.label.trim() || !p || !q) continue;
      nextBook = upsertPriceBookFromItem(
        nextBook,
        {
          name: d.label.trim(),
          store: d.store ?? prefs.preferredStore,
          aisle: d.aisle ?? 'otros',
          unit: d.unit,
          packageSize: q,
          ean: d.ean,
          priceBookId: d.priceBookId,
        },
        { source: d.id === winnerId ? 'store' : 'web', priceCop: Math.round(p) },
      ).book;
    }

    const winnerRes = upsertPriceBookFromItem(
      nextBook,
      {
        name: winnerName,
        store: chosen.store ?? prefs.preferredStore,
        aisle: chosen.aisle ?? 'otros',
        unit: chosen.unit,
        packageSize: qty,
        ean: chosen.ean,
        priceBookId: chosen.priceBookId,
      },
      { source: 'store', priceCop: Math.round(priceCop) },
    );
    nextBook = winnerRes.book;
    const winnerEntry = winnerRes.entry;

    const otherIds = new Set(drafts.filter((d) => d.id !== winnerId).map((d) => d.priceBookId).filter(Boolean));
    const otherNames = new Set(
      drafts.filter((d) => d.id !== winnerId && d.label.trim()).map((d) => normalized(d.label)),
    );
    const baseItems = list.items.filter(
      (i) => !(i.priceBookId && otherIds.has(i.priceBookId)) && !otherNames.has(normalized(i.name)),
    );
    const line = winnerEntry
      ? fromBook(winnerEntry, 1)
      : { name: winnerName, quantity: 1, unit: chosen.unit, aisle: chosen.aisle ?? ('otros' as const), estimatedPriceCop: Math.round(priceCop) };
    const merged = mergeGroupsIntoShoppingList(
      baseItems,
      [{ id: crypto.randomUUID(), name: 'Lista', items: [line], store: chosen.store ?? prefs.preferredStore }],
      nextBook,
    );

    if (await save({ list: { ...list, items: merged }, book: nextBook })) {
      picked(winnerName);
    }
  }

  return (
    <div className="fields compare-sheet">
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Subir foto de etiquetas para comparar"
        onChange={(e) => {
          void readPhoto(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!vault && (
        <div className="picker-chips">
          <Button className="picker-chip" onClick={() => applyDemoPreset('winner')}>
            Ejemplo: Ganador claro
          </Button>
          <Button className="picker-chip" onClick={() => applyDemoPreset('tradeoff')}>
            Ejemplo: Sodio vs precio
          </Button>
          <Button className="picker-chip" onClick={() => applyDemoPreset('calm')}>
            Ejemplo: Diferencia mínima
          </Button>
        </div>
      )}

      <CompareVerdict result={evaluation} onPick={(id) => void pickWinner(id)} />

      <div className="bar compare-tools">
        <Button onClick={() => fileRef.current?.click()}>
          <Camera size={15} />
          Foto de etiquetas
        </Button>
        {drafts.length < 4 && (
          <Button onClick={() => setDrafts((prev) => [...prev, draftFromBook()])}>
            <Plus size={15} />
            Agregar opción
          </Button>
        )}
      </div>

      {photoPreview && (
        <div className="scanner-preview">
          <img alt="Etiquetas a comparar" src={photoPreview} />
          <Button className="review" onClick={() => setShowDisclosure(!showDisclosure)}>
            {showDisclosure ? 'Ocultar qué se enviará' : 'Ver qué se enviará'}
          </Button>
          {showDisclosure && <small>{COMPARE_PHOTO_PROMPT}</small>}
          <div className="bar">
            <Button onClick={() => setPhotoPreview('')}>Cancelar</Button>
            <Button variant="primary" disabled={busy} onClick={() => void analyzePhoto()}>
              Extraer datos con Gemini
            </Button>
          </div>
        </div>
      )}

      {status && <small role="status">{status}</small>}

      {drafts.map((d, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const matches =
          activeAutocomplete === d.id && d.label.trim()
            ? book.filter((p) => normalized(p.name).includes(normalized(d.label))).slice(0, 4)
            : [];
        const unitOptions = allowedUnitsForItem({ name: d.label, aisle: d.aisle, unit: d.unit });
        return (
          <div key={d.id} className="compare-option">
            <div className="bar">
              <Input
                placeholder={`Opción ${letter} (nombre opcional)`}
                value={d.label}
                onFocus={() => setActiveAutocomplete(d.id)}
                onChange={(e) => updateDraft(d.id, { label: e.target.value, priceBookId: undefined })}
              />
              <Button
                className="scan"
                title="Buscar tabla en Open Food Facts"
                aria-label="Buscar en Open Food Facts"
                disabled={busy || (!d.label.trim() && !d.ean)}
                onClick={() => void lookupOffForDraft(d)}
              >
                <Search size={15} />
              </Button>
              {drafts.length > 2 && (
                <Button
                  className="scan"
                  aria-label={`Quitar opción ${letter}`}
                  onClick={() => setDrafts((prev) => prev.filter((x) => x.id !== d.id))}
                >
                  <X size={15} />
                </Button>
              )}
            </div>

            {!!matches.length && (
              <div className="picker-chips">
                {matches.map((m) => (
                  <Button
                    key={m.id}
                    className="picker-chip"
                    onClick={() => {
                      updateDraft(d.id, { ...draftFromBook(m), id: d.id });
                      setActiveAutocomplete(null);
                    }}
                  >
                    {m.name}
                  </Button>
                ))}
              </div>
            )}

            <div className="compare-inputs">
              <Input
                placeholder="Precio COP"
                inputMode="decimal"
                aria-label={`Precio opción ${letter}`}
                value={d.price}
                onChange={(e) => updateDraft(d.id, { price: e.target.value })}
              />
              <Input
                placeholder="Tamaño (ej. 500)"
                inputMode="decimal"
                aria-label={`Tamaño opción ${letter}`}
                value={d.quantity}
                onChange={(e) => updateDraft(d.id, { quantity: e.target.value })}
              />
            </div>

            <Switcher
              label={`Unidad opción ${letter}`}
              options={unitOptions}
              current={d.unit}
              select={(unit) => updateDraft(d.id, { unit })}
            />

            <Button
              className="review"
              aria-expanded={d.showNutrition}
              onClick={() => updateDraft(d.id, { showNutrition: !d.showNutrition })}
            >
              <ChevronDown size={14} />
              {d.showNutrition ? 'Ocultar tabla nutricional' : '+ Tabla nutricional (sodio, proteína, azúcar)'}
            </Button>

            {d.showNutrition && (
              <div className="compare-nutrition-inputs">
                <Input
                  placeholder="Sodio (mg)"
                  aria-label="Sodio mg por 100 g"
                  inputMode="decimal"
                  value={d.sodium}
                  onChange={(e) => updateDraft(d.id, { sodium: e.target.value })}
                />
                <Input
                  placeholder="Prot. (g)"
                  aria-label="Proteína g por 100 g"
                  inputMode="decimal"
                  value={d.protein}
                  onChange={(e) => updateDraft(d.id, { protein: e.target.value })}
                />
                <Input
                  placeholder="Azúcar (g)"
                  aria-label="Azúcares g por 100 g"
                  inputMode="decimal"
                  value={d.sugars}
                  onChange={(e) => updateDraft(d.id, { sugars: e.target.value })}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
