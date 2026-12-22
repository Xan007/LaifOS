import { z } from 'zod';
import {
  shoppingListSchema,
  shoppingGroupSchema,
  priceBookSchema,
  ingredientSchema,
  cop,
} from '../../../schemas/shopping.ts';
import {
  activeId,
  computeShoppingSummary,
  mergeGroupsIntoShoppingList,
  recordPrice,
} from '../../../shopping/index.ts';
import { tool, store, empty, id, text, uuid } from '../base.ts';
import type { LaifosAgentContext as C } from '../types.ts';
const lists = store('shopping_list', shoppingListSchema),
  groups = store('shopping_group', shoppingGroupSchema),
  prices = store('price_book', priceBookSchema);
async function active(c: C) {
  const prev = await c.repo.get('shopping_list', shoppingListSchema, activeId);
  const list = prev ?? shoppingListSchema.parse({ id: activeId, items: [] });
  return { list, save: (patch: Partial<typeof list>) => lists.save(c, { ...list, ...patch }, prev ?? undefined) };
}
const items = z.array(ingredientSchema.extend({ priceBookId: id.optional() })).min(1);
export const shoppingTools = [
  tool('shopping', 'get_shopping_overview', 'Lista, presupuesto y sodio', 'read', empty, async (_, c) => {
    const {
      list: { items, budgetCop },
    } = await active(c);
    return {
      items,
      budgetCop,
      sodiumAlerts: items
        .filter((x) => x.nutrition && ['avoid', 'watch'].includes(x.nutrition.healthVerdict))
        .map((x) => x.name),
      ...computeShoppingSummary(items, budgetCop),
    };
  }),
  tool(
    'shopping',
    'upsert_shopping_items',
    'Añadir productos o editar por id',
    'write',
    z.object({ items: z.array(ingredientSchema.partial().extend({ id: id.optional() })).min(1) }),
    async (a, c) => {
      const { list, save } = await active(c);
      let rows = list.items;
      const book = await prices.list(c);
      for (const { id, ...x } of a.items) {
        if (id && !rows.some((r) => r.id === id)) throw Error();
        if (id) rows = rows.map((r) => (r.id === id ? { ...r, ...x, store: x.store ?? r.store } : r));
        else
          rows = mergeGroupsIntoShoppingList(
            rows,
            [{ name: 'Lista', id: uuid(), items: [ingredientSchema.parse(x)] }],
            book,
          );
      }
      return save({ items: rows });
    },
  ),
  tool(
    'shopping',
    'remove_shopping_items',
    'Quitar productos',
    'destructive',
    z.object({ ids: z.array(id) }),
    async (a, c) => {
      const { list, save } = await active(c);
      return save({ items: list.items.filter((i) => !a.ids.includes(i.id)) });
    },
  ),
  tool('shopping', 'set_shopping_budget', 'Fijar tope COP', 'write', z.object({ budgetCop: cop }), async (a, c) =>
    (await active(c)).save(a),
  ),
  tool('shopping', 'list_shopping_groups', 'Ver grupos', 'read', empty, async (_, c) => groups.list(c)),
  tool('shopping', 'create_shopping_group', 'Guardar grupo', 'write', z.object({ name: text, items }), async (a, c) =>
    groups.save(c, { ...a, id: uuid() }),
  ),
  tool(
    'shopping',
    'load_shopping_group',
    'Sumar grupos y ajustar tope',
    'write',
    z.object({ ids: z.array(id), budgetCop: cop.optional() }),
    async (a, c) => {
      const { list, save } = await active(c);
      return save({
        budgetCop: a.budgetCop ?? list.budgetCop,
        items: mergeGroupsIntoShoppingList(
          list.items,
          await Promise.all(a.ids.map((i) => groups.get(c, i))),
          await prices.list(c),
        ),
      });
    },
  ),
  tool('shopping', 'search_price_book', 'Buscar precios', 'read', z.object({ q: text }), async ({ q }, c) =>
    (await prices.list(c)).filter((p) => p.name.toLowerCase().includes(q.toLowerCase())),
  ),
  tool(
    'shopping',
    'update_price_book_item',
    'Registrar precio por producto',
    'write',
    z.object({ id: id.optional(), name: text, priceCop: cop, source: z.enum(['store', 'web']) }),
    async (a, c) => {
      const prev = a.id ? await prices.get(c, a.id) : undefined;
      return prices.save(
        c,
        recordPrice(prev ?? priceBookSchema.parse({ id: uuid(), name: a.name }), a.priceCop, a.source),
        prev,
      );
    },
  ),
  tool(
    'shopping',
    'search_exito_products',
    'Consultar catálogo externo',
    'read',
    z.object({ q: text }),
    async (a, c) => c.ui('market', a),
  ),
  tool('shopping', 'get_active_shopping_promos', 'Cruzar descuentos con lista', 'read', empty, async (_, c) =>
    c.ui('market', {}),
  ),
];
