import { z } from 'zod';
import { classifySodium } from '../../../packages/core/src/shopping/index.ts';
import { cached, download, searchKey } from './market-exito.ts';

const num = z.number().nonnegative().nullish();
const mg = (v?: number | null) => (v == null ? undefined : Math.round(v * 100000) / 100);
const eanPattern = /^(?:\d{8}|\d{12,14})$/;

export function normalizeNutrition(raw: unknown) {
  const p = z
    .object({
      code: z.string().optional(),
      product_name: z.string().optional(),
      brands: z.string().optional(),
      image_url: z.string().optional(),
      ingredients_text: z.string().optional(),
      nova_group: z.number().int().min(1).max(4).optional(),
      nutriscore_grade: z.string().optional(),
      nutriments: z
        .object({ sodium_100g: num, sodium_serving: num, sugars_100g: num, 'saturated-fat_100g': num })
        .default({}),
    })
    .parse(raw);
  const n = p.nutriments,
    sodiumMgPer100g = mg(n.sodium_100g),
    sodiumMgPerServing = mg(n.sodium_serving);
  return {
    ean: p.code && eanPattern.test(p.code.trim()) ? p.code.trim() : undefined,
    name: p.product_name?.trim() || undefined,
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    imageUrl: p.image_url,
    nutrition: {
      sodiumMgPer100g,
      sodiumMgPerServing,
      sugarsGPer100g: n.sugars_100g ?? undefined,
      saturatedFatGPer100g: n['saturated-fat_100g'] ?? undefined,
      novaGroup: p.nova_group,
      nutriScore: p.nutriscore_grade,
      ingredients: p.ingredients_text?.slice(0, 5000),
      healthVerdict: classifySodium(sodiumMgPer100g, sodiumMgPerServing),
      source: 'openfoodfacts' as const,
      updatedAt: new Date().toISOString(),
    },
  };
}

export const nutrition = (db: D1Database, ean: string) =>
  cached(db, 'ean:' + ean, 168, async () => {
    const data = z
      .object({ product: z.unknown() })
      .parse(JSON.parse(await download('co.openfoodfacts.org', '/api/v2/product/' + ean + '.json')));
    return data.product ? [normalizeNutrition(data.product)] : [];
  });

const searchResponseSchema = z.object({ products: z.array(z.unknown()).default([]) });
const SEARCH_FIELDS = 'code,product_name,brands,image_url,ingredients_text,nova_group,nutriscore_grade,nutriments';

export const searchNutrition = (db: D1Database, query: string) =>
  cached(db, 'offq:' + searchKey(query), 168, async () => {
    const path =
      '/cgi/search.pl?search_terms=' +
      encodeURIComponent(query.trim()) +
      '&search_simple=1&action=process&json=1&page_size=6&fields=' +
      SEARCH_FIELDS;
    let parsed = searchResponseSchema.parse(JSON.parse(await download('co.openfoodfacts.org', path)));
    if (!parsed.products.length) {
      parsed = searchResponseSchema.parse(JSON.parse(await download('world.openfoodfacts.org', path)));
    }
    return parsed.products
      .map((item) => {
        try {
          return normalizeNutrition(item);
        } catch {
          return null;
        }
      })
      .filter((x): x is ReturnType<typeof normalizeNutrition> => !!x && !!x.name);
  });
