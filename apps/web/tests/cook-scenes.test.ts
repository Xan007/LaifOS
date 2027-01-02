import { describe, expect, it } from 'vitest';
import { cookSceneSchema, cookShotSchema, recipeStepSchema } from '@laifos/core';
import { resolveScene } from '../src/features/compras/cook/scene/resolveScene';

describe('cook illustrations', () => {
  it.each([
    ['Corta la cebolla', 'slice', 'onion'],
    ['Hierve el agua', 'boil', 'water'],
    ['Saltea los champiñones', 'saute', 'mushroom'],
    ['Bate los huevos', 'whisk', 'egg'],
    ['Cocina las verduras al vapor', 'steam', 'greens'],
    ['Hornea el pan', 'bake', 'bread'],
    ['Deja reposar la masa', 'rest', 'dough'],
    ['Enfría la fruta', 'chill', 'fruit'],
    ['Escurre la pasta', 'drain', 'pasta'],
    ['Licúa las fresas', 'blend', 'fruit'],
    ['Dora el filete de pollo y corta en cubitos', 'sear', 'chicken'],
    ['Mezcla la salsa y deja reposar', 'mix', 'sauce'],
  ])('handles a legacy step: %s', (text, action, food) => {
    expect(resolveScene({ id: 'legacy', text })).toMatchObject({ action, food });
  });

  it('accepts local drawings but rejects invalid paths, markup and external paint', () => {
    const draw = (path: string, fill = '#fedcba') => cookSceneSchema.safeParse({
      action: 'custom', surface: 'clear', layers: [{ object: 'drawing', easing: 'smooth',
        frames: [{ x: 50, y: 50 }], shapes: [{ path, fill }] }],
    }).success;
    expect(draw('M-20 0 Q0 -24 20 0 L0 12 Z')).toBe(true);
    for (const path of ['M0 0 L3', 'M0 0 L26 4', 'M0 0<script>', 'M0 0 C1 2', 'M0,,2']) {
      expect(draw(path)).toBe(false);
    }
    expect(draw('M0 0 L5 10', 'url(#external)')).toBe(false);
  });

  it('keeps the authored action and infers the cooking vessel', () => {
    const scene = { action: 'mix', hand: 'left', food: 'sauce', finish: 'melted' };
    const step = recipeStepSchema.parse({ id: 's1', track: 'Sartén', text: 'Agrega queso', scene });
    expect(resolveScene(step)).toMatchObject({ ...scene, vessel: 'pan' });
  });

  it('rejects arbitrary instructions and supports every registered action', () => {
    expect(cookSceneSchema.safeParse({ action: 'boil', src: 'unknown' }).success).toBe(false);
    expect(cookSceneSchema.safeParse({ action: 'run' }).success).toBe(false);
    expect(cookSceneSchema.safeParse({ action: 'custom' }).success).toBe(false);
    expect(cookSceneSchema.safeParse({ action: 'pour', then: [{ action: 'custom' }] }).success).toBe(false);
    expect(cookSceneSchema.safeParse({ action: 'mix', layers: [{ object: 'hand', frames: [{ x: -1, y: 30 }] }] }).success).toBe(false);
    for (const action of cookShotSchema.shape.action.options) {
      const step = recipeStepSchema.parse({ id: 'step', text: 'Paso', scene: { action, layers: [{ object: 'egg', frames: [{ x: 40, y: 35 }] }] } });
      expect(resolveScene(step)).toMatchObject({ action, pace: expect.any(String) });
    }
  });
});
