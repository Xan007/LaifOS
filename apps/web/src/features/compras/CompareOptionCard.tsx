import { ChevronDown, Search, X } from 'lucide-react';
import { getEffectivePrice, type CompareUnit, type PriceBookEntry } from '@laifos/core';
import { Button, Input, Switcher } from './Controls';
import { allowedUnitsForItem, normalized } from './presentation';

export type CompareDraft = {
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

export function draftFromBook(p?: PriceBookEntry): CompareDraft {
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

export function buildDemoCompareDrafts(kind: 'winner' | 'tradeoff' | 'calm', firstBookEntry?: PriceBookEntry): CompareDraft[] {
  if (kind === 'winner') {
    return [
      draftFromBook(firstBookEntry),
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
    ];
  }
  if (kind === 'tradeoff') {
    return [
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
    ];
  }
  return [
    { ...draftFromBook(), label: 'Arroz A', price: '7100', quantity: '1000', unit: 'g', aisle: 'despensa' },
    { ...draftFromBook(), label: 'Arroz B', price: '7300', quantity: '1000', unit: 'g', aisle: 'despensa' },
  ];
}

export function CompareOptionCard({
  draft: d,
  idx,
  canRemove,
  busy,
  book,
  activeAutocomplete,
  setActiveAutocomplete,
  updateDraft,
  onLookupOff,
  onRemove,
}: {
  draft: CompareDraft;
  idx: number;
  canRemove: boolean;
  busy: boolean;
  book: PriceBookEntry[];
  activeAutocomplete: string | null;
  setActiveAutocomplete: (id: string | null) => void;
  updateDraft: (id: string, patch: Partial<CompareDraft>) => void;
  onLookupOff: (d: CompareDraft) => void;
  onRemove: (id: string) => void;
}) {
  const letter = String.fromCharCode(65 + idx);
  const matches =
    activeAutocomplete === d.id && d.label.trim()
      ? book.filter((p) => normalized(p.name).includes(normalized(d.label))).slice(0, 4)
      : [];
  const unitOptions = allowedUnitsForItem({ name: d.label, aisle: d.aisle, unit: d.unit });

  return (
    <div className="compare-option">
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
          onClick={() => onLookupOff(d)}
        >
          <Search size={15} />
        </Button>
        {canRemove && (
          <Button
            className="scan"
            aria-label={`Quitar opción ${letter}`}
            onClick={() => onRemove(d.id)}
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
}
