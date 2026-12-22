import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  computeShoppingSummary,
  finalizeShoppingTrip,
  findPrice,
  priceBookSchema,
  type ShoppingItem,
  type ShoppingGroup,
  type PriceBookEntry,
} from '@laifos/core';
import { Button, Input } from './Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useBackHandler } from '../../lib/navigation-history';
import { timing, springs } from '../../lib/motion';
import { useShopping } from './hooks/useShopping';
import { useExchange } from './hooks/useExchange';
import { CurrencyContext } from './currency';
import { CurrencyPanel } from './CurrencyPanel';

import { type Vault } from './types';
import { Budget } from './Budget';
import { ShoppingList } from './ShoppingList';
import { ProductQuickSheet } from './Product';
import { Catalog } from './Catalog';
import { Recipe } from './Recipe';
import { Groups, GroupEditor } from './Groups';
import { Offers, Inbox } from './Panels';
import { Scanner } from './Scanner';
import { Universal } from './Universal';
import { displayDay, groupPromos } from './presentation';
import { today } from './market';
import './shopping.css';
export function Shopping({ vault }: { vault?: Vault }) {
  const { data, save, prefs, changeCurrency, error, parcels, offers, offline, process } = useShopping(vault);
  const [store, toggle] = useState(false),
    [text, set] = useState(''),
    [panel, open] = useState(''),
    [name, rename] = useState('');
  const [row, focus] = useState<ShoppingItem>(),
    [group, choose] = useState<ShoppingGroup>(),
    [product, inspect] = useState<PriceBookEntry>();
  const [notice, notify] = useState('');
  useBackHandler(store, () => toggle(false));

  const fx = useExchange(prefs.currency, panel === 'Moneda');
  const { money } = fx;
  if (!data) return <p>{error || 'Abriendo compras…'}</p>;
  const controls = { data, save, prefs, vault };
  const { list, book, groups } = data,
    { items } = list;
  const s = computeShoppingSummary(items, list.budgetCop);
  const promos = groupPromos(offers, today());
  function close() {
    open('');
    focus(undefined);
    choose(undefined);
    inspect(undefined);
    rename('');
  }
  function show(p: PriceBookEntry) {
    inspect(p);
    open('Ficha de producto');
  }
  function edit(x: ShoppingItem) {
    focus(x);
    inspect(findPrice(x, book) ?? priceBookSchema.parse({ ...x, id: crypto.randomUUID() }));
    open('Editar producto');
  }
  function editGroup(g: ShoppingGroup) {
    choose(g);
    open(g.name ? 'Editar grupo' : 'Crear grupo');
  }
  const parcel = parcels[0];
  const savingGroup = panel === 'Guardar como grupo';
  return (
    <CurrencyContext.Provider value={fx}>
      <section className="market market-page">
        <Budget
          {...controls}
          {...{ store, toggle, open }}
          count={parcels.reduce((n, p) => n + p.payload.items.length, 0)}
          offers={promos.filter((p) => p.active).length}
        />
        <AnimatePresence initial={false}>
          {!store && (
            <motion.div
              key="universal"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={timing.quick}
            >
              <Universal {...controls} {...{ text, set, open }} />
            </motion.div>
          )}
        </AnimatePresence>
        {prefs.currency && prefs.currency !== fx.code ? (
          <small>{fx.status} Mostrando COP.</small>
        ) : (
          fx.code !== 'COP' && fx.status.startsWith('No se') && <small>Usando la última tasa guardada.</small>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && (
          <motion.p
            role="status"
            className="notice"
            animate={{ opacity: 0 }}
            transition={{ ...timing.section, delay: 2 }}
            onAnimationComplete={() => notify('')}
          >
            {notice}
          </motion.p>
        )}
        <ShoppingList {...controls} {...{ store, edit, open }} />
        {!store && !!list.history?.length && (
          <details>
            <summary>Compras anteriores</summary>
            {list.history.map((t) => (
              <p key={t.date}>
                <time>
                  {displayDay(new Date(t.date).toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' }), today())}
                </time>{' '}
                <strong>{money(t.totalCop)}</strong>
                <small>{t.items.map((x) => x.name).join(', ')}</small>
              </p>
            ))}
          </details>
        )}
        <AnimatePresence>
          {panel && (
            <BottomSheet title={panel} close={close}>
              <motion.div
                key={panel}
                className="market market-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={springs.sheet}
              >
                {error && <p role="alert">{error}</p>}
                {panel === 'Moneda' && (
                  <CurrencyPanel
                    preferred={prefs.currency}
                    save={async (currency) => {
                      await changeCurrency(currency);
                      close();
                    }}
                  />
                )}
                {panel === 'Grupos' && (
                  <Groups
                    {...controls}
                    edit={editGroup}
                    loaded={(title) => {
                      notify('Grupo añadido: ' + title);
                      close();
                    }}
                  />
                )}
                {group && (
                  <GroupEditor
                    {...controls}
                    group={group}
                    close={() => {
                      choose(undefined);
                      open('Grupos');
                    }}
                  />
                )}
                {(panel === 'Libro de precios' || panel === 'Buscar en Éxito') && (
                  <Catalog
                    {...controls}
                    add={panel === 'Buscar en Éxito'}
                    initial={panel === 'Buscar en Éxito' ? text.trim() : undefined}
                    show={show}
                    close={() => {
                      set('');
                      close();
                    }}
                  />
                )}
                {panel === 'Ofertas' && <Offers offers={promos} items={items} offline={offline} />}
                {panel === 'Buzón de Gemini' && parcel && (
                  <Inbox
                    parcel={parcel}
                    process={async (p, apply) => {
                      const ok = await process(p, apply);
                      if (ok && parcels.length === 1) close();
                    }}
                  />
                )}
                {panel === 'Receta / IA' && (
                  <Recipe
                    {...controls}
                    initial={text}
                    close={() => {
                      set('');
                      close();
                    }}
                  />
                )}
                {product && <ProductQuickSheet {...controls} product={product} row={row} close={close} />}
                {panel === 'Cámara' && <Scanner {...controls} show={show} />}
                {(panel === 'Finalizar compra' || savingGroup) && (
                  <>
                    <div className="fields">
                      <p>
                        {s.checkedCount === 1 ? '1 producto' : s.checkedCount + ' productos'} por{' '}
                        <strong>{money(s.inCartTotalCop)}</strong>.
                        {!savingGroup &&
                          items.length > s.checkedCount &&
                          ' Pendientes: ' + (items.length - s.checkedCount) + '.'}
                      </p>
                      <label>
                        {savingGroup ? 'Productos en carrito' : 'Guardar como grupo reutilizable (opcional)'}
                        <Input
                          placeholder="Nombre del grupo"
                          maxLength={160}
                          value={name}
                          onChange={(e) => rename(e.target.value)}
                        />
                      </label>
                      {groups.some((g) => g.name.toLowerCase() === name.trim().toLowerCase()) && (
                        <small>Se actualizará el grupo existente.</small>
                      )}
                    </div>
                    <Button
                      variant="primary"
                      disabled={savingGroup && !name.trim()}
                      onClick={async () => {
                        const r = finalizeShoppingTrip(list, book, name.trim(), groups);
                        const next = r.group ? [r.group, ...groups.filter((g) => g.id !== r.group?.id)] : groups;
                        if (
                          await save(savingGroup ? { groups: next } : { list: r.list, book: r.book, groups: next })
                        ) {
                          close();
                          if (!savingGroup) toggle(false);
                          else notify('Grupo guardado');
                        }
                      }}
                    >
                      {savingGroup ? 'Guardar grupo' : 'Confirmar compra'}
                    </Button>
                  </>
                )}
              </motion.div>
            </BottomSheet>
          )}
        </AnimatePresence>
      </section>
    </CurrencyContext.Provider>
  );
}
