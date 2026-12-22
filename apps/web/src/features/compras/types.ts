import type { ShoppingListState, ShoppingGroup, PriceBookEntry, Incoming, ShoppingPreferences } from '@laifos/core';
import type { VaultContextValue } from '../vault/VaultContext';
export type Data = { list: ShoppingListState; book: PriceBookEntry[]; groups: ShoppingGroup[] };
export type Parcel = { id: string; payload: Incoming };
export type Promo = {
  title: string;
  day?: string;
  categories: string[];
  paymentMethod?: string;
  sourceChannel?: string;
  publishedAt?: string;
  postUrl?: string;
  summary?: string;
};
export type Vault = VaultContextValue;
export type Controls = {
  data: Data;
  save: (patch: Partial<Data>) => Promise<boolean>;
  prefs: ShoppingPreferences;
  vault?: Vault;
};

export const labels = {
  proteinas: 'Proteínas',
  frutas_verduras: 'Frutas y verduras',
  despensa: 'Despensa',
  lacteos: 'Lácteos',
  bebidas: 'Bebidas',
  aseo: 'Aseo',
  panaderia: 'Panadería',
  otros: 'Otros',
};
export const verdicts = {
  good: 'Bajo en sodio',
  watch: 'Revisar sodio',
  avoid: 'Alto en sodio',
  unknown: 'Sin datos',
};
