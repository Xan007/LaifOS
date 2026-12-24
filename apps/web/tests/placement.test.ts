import { it, expect } from 'vitest';
import { distributeSurfaces, visiblePlatform } from '../src/features/entities/placement';
import { parseCommand, suggestions } from '../src/features/entities/talk';
const mobile = { width: 390, height: 844, top: 48, dock: 72 };
const ledge = { left: 10, right: 150, width: 140, height: 44, top: 300 };
it('allows a ledge anywhere in the usable viewport', () => {
  expect(visiblePlatform(ledge, mobile, 72)).toBe(true);
  expect(visiblePlatform({ ...ledge, top: 771, height: 1 }, mobile, 72)).toBe(true);
});
it('skips controls behind the dock or too close to the header', () => {
  for (const top of [119, 772, 830]) expect(visiblePlatform({ ...ledge, top }, mobile, 72)).toBe(false);
});
it('only matches explicit local actions', () => {
  expect(parseCommand('¡Siéntate, por favor!')).toBe('Siéntate');
  expect(parseCommand('No saltes')).toBeUndefined();
  expect(parseCommand('Borra mis notas')).toBeUndefined();
});
it('deduplicates new phrases and respects the profile size limit', () => {
  expect(suggestions('1. hola!\n- Otra\nOtra\n' + 'a'.repeat(121), ['Hola'])).toEqual(['Otra']);
});

it('retains the bottom of the screen when many controls occupy the top', () => {
  const items = Array.from({length: 200}, (_, id) => ({
    id, kind: 'laifos_dom' as const, left: 0, right: 80, top: id === 199 ? 760 : 110,
  }));
  const selected = distributeSurfaces(items, mobile);
  expect(selected).toHaveLength(160);
  expect(selected.at(-1)?.id).toBe(199);
});
