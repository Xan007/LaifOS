import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COOK_MOTIONS, cookSceneSchema, cookShotSchema, recipeStepSchema } from '@laifos/core';
import { resolveScene } from '../src/features/compras/cook/scene/resolveScene';
import { finishFoodColor, mixHex, tintPalette } from '../src/features/compras/cook/scene/colorMix';
import { expandHeldTimeline, resolveLayerAnimation } from '../src/features/compras/cook/scene/motionPresets';
import { CookIllustration } from '../src/features/compras/cook/scene/CookIllustration';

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

  it('detects new oven, airfryer, dry, and utensil actions cleanly', () => {
    expect(resolveScene({ id: 'n1', text: 'Precalienta el horno a 180 °C', heat: 'horno' })).toMatchObject({
      action: 'preheat',
      vessel: 'oven',
      food: undefined,
    });
    expect(resolveScene({ id: 'n2', text: 'Precalienta la freidora de aire', heat: 'airfryer' })).toMatchObject({
      action: 'preheat',
      vessel: 'airfryer',
      food: undefined,
    });
    expect(resolveScene({ id: 'n3', text: 'Tamiza el almidón en el bol' })).toMatchObject({
      action: 'sift',
      food: 'powder',
      vessel: 'bowl',
    });
    expect(resolveScene({ id: 'n4', text: 'Machaca las especias en mortero' })).toMatchObject({
      action: 'crush',
      food: 'spices',
    });
    expect(resolveScene({ id: 'n5', text: 'Presiona los panderitos en bandeja' })).toMatchObject({
      action: 'press',
      food: 'pastry',
      vessel: 'tray',
    });
    expect(
      resolveScene({
        id: 'n6',
        text: 'Hornea',
        scene: { action: 'bake', food: 'pastry', vessel: 'tray', finish: 'plain', toFinish: 'golden' },
      }),
    ).toMatchObject({ action: 'bake', vessel: 'tray', fromFinish: 'plain', toFinish: 'golden' });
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
      const step = recipeStepSchema.parse({
        id: 'step',
        text: 'Paso',
        scene: { action, layers: [{ object: 'egg', frames: [{ x: 40, y: 35 }] }] },
      });
      expect(resolveScene(step)).toMatchObject({ action, pace: expect.any(String) });
    }
  });

  it('mixes tint palettes and finish colors deterministically', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    const cocoa = tintPalette('#fff6e4', '#7a4b38');
    expect(cocoa.base).toBe('#7a4b38');
    expect(cocoa.light).not.toBe(cocoa.base);
    expect(cocoa.dark).not.toBe(cocoa.base);
    expect(finishFoodColor('#f6d8a6', 'plain')).toBe('#f6d8a6');
    expect(finishFoodColor('#f6d8a6', 'golden')).not.toBe('#f6d8a6');
    expect(finishFoodColor('#ffe57f', 'melted')).not.toBe('#ffe57f');
  });

  it('resolves all 7 motion presets and expands hold keyframes', () => {
    for (const motion of COOK_MOTIONS) {
      const anim = resolveLayerAnimation({ object: 'fork', motion, anchor: 'tray' });
      expect(anim.frames.length).toBeGreaterThanOrEqual(3);
      const track = expandHeldTimeline(anim.frames, anim.easing);
      expect(track.moves).toBe(true);
    }
    const held = expandHeldTimeline(
      [
        { x: 50, y: 40, turn: 0, sx: 1, sy: 1, opacity: 1, hold: 0 },
        { x: 50, y: 70, turn: 0, sx: 1.2, sy: 0.75, opacity: 1, hold: 1 },
        { x: 50, y: 40, turn: 0, sx: 1, sy: 1, opacity: 1, hold: 0 },
      ],
      'snap',
    );
    expect(held.keyTimes).toBe('0.0000;0.3333;0.6667;1.0000');
    expect(held.scales).toContain('1.2 0.75;1.2 0.75');
  });

  it('renders key scenes including primitives, preheat, press, bake transition, and jar', () => {
    const cases = [
      { id: 'r1', text: 'Precalienta', scene: { action: 'preheat' as const, vessel: 'oven' as const } },
      {
        id: 'r2',
        text: 'Marca',
        scene: {
          action: 'press' as const,
          food: 'pastry' as const,
          vessel: 'tray' as const,
          layers: [{ object: 'fork' as const, motion: 'press' as const, anchor: 'tray' as const }],
        },
      },
      {
        id: 'r3',
        text: 'Hornea',
        scene: {
          action: 'bake' as const,
          food: 'pastry' as const,
          vessel: 'tray' as const,
          finish: 'plain' as const,
          toFinish: 'golden' as const,
          seconds: 4,
        },
      },
      {
        id: 'r4',
        text: 'Primitivas',
        scene: {
          action: 'custom' as const,
          surface: 'clear' as const,
          layers: [
            {
              object: 'drawing' as const,
              shapes: [
                { type: 'circle' as const, cx: 0, cy: 0, r: 5, fill: '#ea7650' },
                { type: 'ellipse' as const, cx: 0, cy: 6, rx: 10, ry: 4, fill: '#f6d8a6' },
                { type: 'rect' as const, x: -5, y: -5, w: 10, h: 10, rx: 2, fill: '#ffe57f' },
                { type: 'line' as const, x1: -8, y1: 0, x2: 8, y2: 0, stroke: '#573748' },
              ],
              frames: [{ x: 50, y: 50 }],
            },
          ],
        },
      },
    ];
    for (const step of cases) {
      const html = renderToStaticMarkup(createElement(CookIllustration, { step, paused: true, toggle: () => {} }));
      expect(html).toContain('<svg');
      expect(html).toContain(`data-action="${step.scene.action}"`);
    }
    const primHtml = renderToStaticMarkup(createElement(CookIllustration, { step: cases[3]!, paused: true, toggle: () => {} }));
    expect(primHtml).toContain('<circle');
    expect(primHtml).toContain('<ellipse');
    expect(primHtml).toContain('<rect');
    expect(primHtml).toContain('<line');
  });
});
