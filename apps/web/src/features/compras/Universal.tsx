import { useState } from 'react';
import { Camera, ChefHat, Layers, Plus } from 'lucide-react';
import {
  classifySodium,
  getEffectivePrice,
  mergeGroupsIntoShoppingList,
  parseRecipeOrPromptToShoppingItems,
  upsertPriceBookFromItem,
  type OffProduct,
  type PriceBookEntry,
  type ShoppingGroup,
} from '@laifos/core';
import { useBackHandler } from '../../lib/navigation-history';
import { ProductImage } from '../../components/ui/ProductImage';
import { Skeleton } from '../../components/ui/Skeleton';
import { useDelayedLoading } from '../../components/ui/hooks/useDelayedLoading';
import { Button } from './Controls';
import { useOffSearch } from './hooks/useOffSearch';
import { fetchOffProduct } from './market';
import { fromBook, measure, suggestions, normalized } from './presentation';
import { useCurrency } from './currency';
import { type Controls } from './types';

function inferAisle(name: string): PriceBookEntry['aisle'] {
  const s = normalized(name);
  if (/leche|yogur|queso|mantequilla|crema de leche|kumis|kefir/.test(s)) return 'lacteos';
  if (/pollo|pechuga|carne|res|cerdo|pescado|atun|salmon|huevo|jamon/.test(s)) return 'proteinas';
  if (/banano|manzana|aguacate|tomate|cebolla|papa|limon|cilantro|espinaca|zanahoria|brocoli|fruta|verdura/.test(s))
    return 'frutas_verduras';
  if (/pan|arepa|tortilla|galleta|ponque|croissant/.test(s)) return 'panaderia';
  if (/agua|jugo|gaseosa|cafe|te\b|cerveza|vino|bebida/.test(s)) return 'bebidas';
  if (/jabon|detergente|shampoo|papel|aseo|cloro|desinfectante/.test(s)) return 'aseo';
  return 'despensa';
}

export function Universal({
  data: { list, book, groups },
  save,
  prefs,
  vault,
  text,
  set,
  open,
}: Controls & { text: string; set: (s: string) => void; open: (s: string) => void }) {
  const { money } = useCurrency();
  const [focused, focus] = useState(false);
  const q = text.trim();
  const recipe =
    /[\n;,]|\b(mercado|receta|presupuesto|semana|prepara|quiero|necesito|comprar)\b/i.test(text) ||
    q.length > 42 ||
    q.split(/\s+/).length > 5;
  const localHits = suggestions(q, book);
  const groupHits = q.length >= 2 && !recipe
    ? groups.filter((g) => normalized(g.name).includes(normalized(q))).slice(0, 3)
    : [];
  const off = useOffSearch(vault, q, focused && q.length >= 2 && !recipe);
  const showOffSkeleton = useDelayedLoading(off.status === 'loading', { showDelayMs: 120, minDisplayMs: 220 });
  const visible = focused && !!q && !recipe;
  useBackHandler(visible, () => focus(false));

  async function addLocal(p?: PriceBookEntry) {
    const found = p ?? localHits.find((x) => normalized(x.name) === normalized(q) || x.ean === q);
    const x = found ? fromBook(found) : parseRecipeOrPromptToShoppingItems(q)[0];
    if (!x || x.quantity <= 0 || x.quantity > 100000) {
      open('Receta / IA');
      return;
    }
    const nextBook = found
      ? book
      : upsertPriceBookFromItem(book, { ...x, store: x.store ?? prefs.preferredStore }).book;
    const items = mergeGroupsIntoShoppingList(
      list.items,
      [{ id: crypto.randomUUID(), name: 'Lista', items: [x], store: prefs.preferredStore }],
      nextBook,
    );
    if (await save({ list: { ...list, items }, book: nextBook })) set('');
  }

  async function addGroup(g: ShoppingGroup) {
    const items = mergeGroupsIntoShoppingList(list.items, [g], book);
    if (await save({ list: { ...list, items } })) {
      set('');
      focus(false);
    }
  }

  async function addOffProduct(p: OffProduct) {
    const unit = p.unit === 'g' || p.unit === 'kg' || p.unit === 'ml' || p.unit === 'l' ? 'paq' : 'und';
    const item = {
      name: p.name,
      brand: p.brand,
      ean: /^\d{8}$|^\d{12,14}$/.test(p.code) ? p.code : undefined,
      quantity: 1,
      unit: unit as PriceBookEntry['unit'],
      packageSize: p.packageSize,
      aisle: inferAisle(p.name),
      store: prefs.preferredStore,
      imageUrl: p.imageUrl,
      imageThumbUrl: p.imageThumbUrl,
    };
    const nextBook = upsertPriceBookFromItem(book, {
      ...item,
      unit: p.unit ?? 'und',
    }).book;
    const items = mergeGroupsIntoShoppingList(
      list.items,
      [{ id: crypto.randomUUID(), name: 'Lista', items: [item], store: prefs.preferredStore }],
      nextBook,
    );
    if (await save({ list: { ...list, items }, book: nextBook })) {
      set('');
      focus(false);
    }

    // Silent background hydration of full nutrition from OFF v3
    if (item.ean) {
      void fetchOffProduct(vault, item.ean).then((res) => {
        const prod = res.product;
        if (!prod?.nutrition) return;
        const nutrition = {
          sodiumMgPer100g: prod.nutrition.sodiumMg,
          sugarsGPer100g: prod.nutrition.sugarG,
          saturatedFatGPer100g: prod.nutrition.saturatedFatG,
          novaGroup: prod.novaGroup,
          nutriScore: prod.nutriscore,
          ingredients: prod.ingredients,
          healthVerdict: classifySodium(prod.nutrition.sodiumMg) as 'good' | 'watch' | 'avoid' | 'unknown',
          source: 'openfoodfacts' as const,
          updatedAt: new Date().toISOString(),
        };
        const hydratedBook = upsertPriceBookFromItem(nextBook, {
          ...item,
          unit: prod.unit ?? p.unit ?? 'und',
          imageUrl: prod.imageUrl ?? item.imageUrl,
          imageThumbUrl: prod.imageThumbUrl ?? item.imageThumbUrl,
          nutrition,
        }).book;
        void save({ book: hydratedBook });
      });
    }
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
        placeholder="Busca un producto, marca o agrega a tu lista..."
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
            if (!q) return;
            if (recipe) open('Receta / IA');
            else void addLocal();
          }
        }}
      />
      <Button title="Escanear código de barras" aria-label="Cámara" onClick={() => open('Cámara')}>
        <Camera size={19} />
      </Button>
      {recipe && (
        <Button
          className="order"
          title="Importar como receta o lista"
          aria-label="Importar como receta"
          onClick={() => open('Receta / IA')}
        >
          <ChefHat size={17} />
          Importar
        </Button>
      )}
      {visible && (
        <div className="suggestions" onMouseDown={(e) => e.preventDefault()}>
          {groupHits.map((g) => (
            <Button key={'g-' + g.id} onClick={() => void addGroup(g)}>
              <span className="off-row">
                <Layers size={16} />
                <span>
                  {g.name}
                  <small>{g.items.length} productos, cargar grupo</small>
                </span>
              </span>
              <Plus size={15} />
            </Button>
          ))}
          {localHits.map((p) => (
            <Button key={p.id} onClick={() => void addLocal(p)}>
              <span className="off-row">
                {(p.imageThumbUrl || p.imageUrl) && (
                  <ProductImage src={p.imageThumbUrl ?? p.imageUrl} className="off-thumb" />
                )}
                <span>
                  {p.name}
                  <small>{measure(fromBook(p), book)}</small>
                </span>
              </span>
              {money(getEffectivePrice(p).priceCop)}
            </Button>
          ))}
          {(off.status === 'loading' || off.status === 'ok' || off.status === 'empty' || off.status === 'error') && (
            <div className="suggestions-section-label">
              {off.status === 'loading'
                ? 'Buscando en Open Food Facts…'
                : off.status === 'empty'
                  ? 'Sin coincidencias en Open Food Facts'
                  : off.status === 'error'
                    ? 'No pudimos conectar con Open Food Facts ahora'
                    : 'Open Food Facts (Colombia)'}
            </div>
          )}
          {showOffSkeleton && <Skeleton kind="off-search" immediate label="Buscando productos…" />}
          {off.status === 'error' && (
            <Button onClick={off.retry}>
              <span>Reintentar búsqueda</span>
            </Button>
          )}
          {!showOffSkeleton && off.results.map((p) => (
            <Button key={'off-' + p.code} onClick={() => void addOffProduct(p)}>
              <span className="off-row">
                <ProductImage src={p.imageThumbUrl} className="off-thumb" />
                <span>
                  {p.name}
                  <small>
                    {[p.brand, p.quantityLabel, p.novaGroup ? `NOVA ${p.novaGroup}` : '']
                      .filter(Boolean)
                      .join(' — ')}
                  </small>
                </span>
              </span>
              <Plus size={15} />
            </Button>
          ))}
          {!localHits.some((p) => normalized(p.name) === normalized(q)) && (
            <Button onClick={() => void addLocal()}>
              <span>Agregar «{q}» tal cual</span>
              <Plus size={16} />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
