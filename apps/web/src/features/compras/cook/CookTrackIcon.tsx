import {
  Blend,
  ChefHat,
  Coffee,
  CookingPot,
  Flame,
  Microwave,
  Salad,
  Snowflake,
  Soup,
  Utensils,
  Wheat,
} from 'lucide-react';
import type { CookTrack } from '@laifos/core';

function normalize(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

export function CookTrackIcon({
  track,
  size = 14,
}: {
  track?: Pick<CookTrack, 'id' | 'label'> | string;
  size?: number;
}) {
  const raw = typeof track === 'string' ? track : `${track?.id ?? ''} ${track?.label ?? ''}`;
  const key = normalize(raw);

  if (/\b(olla|pasta|agua|arroz|caldo|hervir|vapor|cacerola)\b/.test(key)) {
    return <CookingPot size={size} aria-hidden />;
  }
  if (/\b(salsa|crema|sopa|guiso|estofado|pure)\b/.test(key)) {
    return <Soup size={size} aria-hidden />;
  }
  if (/\b(horno|air\s*fryer|airfryer|freidora|micro|gratinar|tostar)\b/.test(key)) {
    return <Microwave size={size} aria-hidden />;
  }
  if (/\b(sarten|plancha|parrilla|wok|sofrito|pollo|carne|pescado|asado|dora)\b/.test(key)) {
    return <Flame size={size} aria-hidden />;
  }
  if (/\b(ensalada|verdura|vegetal|guarnicion|fresco|picado|hierbas)\b/.test(key)) {
    return <Salad size={size} aria-hidden />;
  }
  if (/\b(frio|nevera|refri|congel|hielo|marin)\b/.test(key)) {
    return <Snowflake size={size} aria-hidden />;
  }
  if (/\b(masa|pan|arepa|harina|reposteria|postre)\b/.test(key)) {
    return <Wheat size={size} aria-hidden />;
  }
  if (/\b(licua|mezcla|aderezo|vinagreta|batir|batido)\b/.test(key)) {
    return <Blend size={size} aria-hidden />;
  }
  if (/\b(cafe|te|bebida|infusion)\b/.test(key)) {
    return <Coffee size={size} aria-hidden />;
  }
  if (/\b(emplat|servir|final|montaje)\b/.test(key)) {
    return <ChefHat size={size} aria-hidden />;
  }
  return <Utensils size={size} aria-hidden />;
}
