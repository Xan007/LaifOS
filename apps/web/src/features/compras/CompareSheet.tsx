import { useRef, useState } from 'react';
import { Camera, Plus } from 'lucide-react';
import {
  evaluateProductComparison,
  mergeGroupsIntoShoppingList,
  upsertPriceBookFromItem,
  type PriceBookEntry,
} from '@laifos/core';
import { Button } from './Controls';
import { CompareVerdict } from './CompareVerdict';
import { COMPARE_PHOTO_PROMPT, extractCompareFromPhoto } from './ask';
import { market } from './market';
import { fromBook, normalized } from './presentation';
import type { Controls } from './types';
import {
  buildDemoCompareDrafts,
  CompareOptionCard,
  draftFromBook,
  type CompareDraft,
} from './CompareOptionCard';
import { buildCompareCandidates, parsePositiveNumber as numVal, readResizedPhotoDataUrl } from './compareHelpers';

type OffHit = {
  ean?: string;
  name?: string;
  nutrition?: { sodiumMgPer100g?: number; sugarsGPer100g?: number; novaGroup?: 1 | 2 | 3 | 4 };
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
  const [drafts, setDrafts] = useState<CompareDraft[]>(() => [draftFromBook(initialA), draftFromBook()]);
  const [activeAutocomplete, setActiveAutocomplete] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function updateDraft(id: string, patch: Partial<CompareDraft>) {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  async function lookupOffForDraft(d: CompareDraft) {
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
      setPhotoPreview(await readResizedPhotoDataUrl(file));
      setStatus('Foto lista. Revisa qué se enviará y pulsa extraer datos.');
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

  const candidates = buildCompareCandidates(drafts, prefs.preferredStore);

  const evaluation = evaluateProductComparison(candidates, book, prefs);

  async function pickWinner(winnerId: string) {
    const chosen = drafts.find((d) => d.id === winnerId);
    const priceCop = chosen ? numVal(chosen.price) : undefined;
    const qty = chosen ? numVal(chosen.quantity) : undefined;
    if (!chosen || !priceCop || !qty) return;

    const winnerName = chosen.label.trim() || `Opción ${String.fromCharCode(65 + drafts.indexOf(chosen))}`;
    let nextBook = [...book];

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
          <Button className="picker-chip" onClick={() => setDrafts(buildDemoCompareDrafts('winner', book[0]))}>
            Ejemplo: Ganador claro
          </Button>
          <Button className="picker-chip" onClick={() => setDrafts(buildDemoCompareDrafts('tradeoff', book[0]))}>
            Ejemplo: Sodio vs precio
          </Button>
          <Button className="picker-chip" onClick={() => setDrafts(buildDemoCompareDrafts('calm', book[0]))}>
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

      {drafts.map((d, idx) => (
        <CompareOptionCard
          key={d.id}
          draft={d}
          idx={idx}
          canRemove={drafts.length > 2}
          busy={busy}
          book={book}
          activeAutocomplete={activeAutocomplete}
          setActiveAutocomplete={setActiveAutocomplete}
          updateDraft={updateDraft}
          onLookupOff={(item) => void lookupOffForDraft(item)}
          onRemove={(id) => setDrafts((prev) => prev.filter((x) => x.id !== id))}
        />
      ))}
    </div>
  );
}
