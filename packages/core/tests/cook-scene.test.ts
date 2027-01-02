import { describe, expect, it } from 'vitest';
import {
  COOK_ACTIONS,
  COOK_ANCHORS,
  COOK_FOODS,
  COOK_MOTIONS,
  COOK_SURFACE_ANCHORS,
  COOK_VESSELS,
  cookSceneSchema,
} from '../src/index.ts';

describe('cook scene schema extensions', () => {
  it('supports empty preheat scenes for oven and airfryer', () => {
    expect(cookSceneSchema.parse({ action: 'preheat', vessel: 'oven' })).toEqual({
      action: 'preheat',
      vessel: 'oven',
    });
    expect(cookSceneSchema.parse({ action: 'preheat', vessel: 'airfryer', seconds: 3 })).toEqual({
      action: 'preheat',
      vessel: 'airfryer',
      seconds: 3,
    });
  });

  it('supports new foods, vessels, actions, tint, and toFinish transitions', () => {
    for (const food of ['powder', 'butter', 'spices', 'pastry']) {
      expect(COOK_FOODS).toContain(food);
      expect(
        cookSceneSchema.safeParse({
          action: 'mix',
          food,
          tint: '#7a4b38',
          fromFinish: 'plain',
          toFinish: 'melted',
        }).success,
      ).toBe(true);
    }
    for (const vessel of ['tray', 'airfryer', 'oven', 'jar']) {
      expect(COOK_VESSELS).toContain(vessel);
    }
    for (const action of ['preheat', 'press', 'sift', 'crush']) {
      expect(COOK_ACTIONS).toContain(action);
    }
    for (const badTint of ['red', '#fff', '#12345', 'url(#x)', 'rgb(0,0,0)']) {
      expect(cookSceneSchema.safeParse({ action: 'sift', food: 'powder', tint: badTint }).success).toBe(false);
    }
  });

  it('supports semantic motion presets without frames and rejects layers missing both', () => {
    for (const motion of COOK_MOTIONS) {
      expect(
        cookSceneSchema.safeParse({
          action: 'press',
          layers: [{ object: 'fork', motion, anchor: 'tray', dx: 2, dy: -4, size: 1.1 }],
        }).success,
      ).toBe(true);
    }
    for (const anchor of COOK_ANCHORS) {
      expect(COOK_SURFACE_ANCHORS[anchor]).toEqual({
        x: expect.any(Number),
        y: expect.any(Number),
      });
    }
    expect(
      cookSceneSchema.safeParse({
        action: 'press',
        layers: [{ object: 'fork' }],
      }).success,
    ).toBe(false);
  });

  it('supports scaleX, scaleY, and hold on manual keyframes and validates bounds', () => {
    expect(
      cookSceneSchema.safeParse({
        action: 'press',
        layers: [
          {
            object: 'pastry',
            frames: [
              { x: 50, y: 73, scaleX: 1, scaleY: 1, hold: 0.2 },
              { x: 50, y: 75, scaleX: 1.35, scaleY: 0.65, hold: 0.8 },
              { x: 50, y: 73, scaleX: 1, scaleY: 1 },
            ],
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      cookSceneSchema.safeParse({
        action: 'press',
        layers: [{ object: 'pastry', frames: [{ x: 50, y: 73, scaleX: 2.5 }] }],
      }).success,
    ).toBe(false);
    expect(
      cookSceneSchema.safeParse({
        action: 'press',
        layers: [{ object: 'pastry', frames: [{ x: 50, y: 73, hold: 6 }] }],
      }).success,
    ).toBe(false);
  });

  it('supports simple geometric primitives in drawing alongside legacy path', () => {
    const parsed = cookSceneSchema.safeParse({
      action: 'custom',
      surface: 'clear',
      layers: [
        {
          object: 'drawing',
          shapes: [
            { path: 'M-10 0 L10 0 Z', fill: '#f6d8a6' },
            { type: 'circle', cx: 0, cy: 0, r: 8, fill: '#ea7650', stroke: '#573748', width: 2 },
            { type: 'ellipse', cx: 0, cy: 5, rx: 12, ry: 6, fill: '#ffe57f' },
            { type: 'rect', x: -10, y: -5, w: 20, h: 10, rx: 3, fill: 'none', stroke: '#573748' },
            { type: 'line', x1: -10, y1: 0, x2: 10, y2: 0, stroke: '#8a502d', width: 2 },
          ],
          frames: [{ x: 50, y: 50 }],
        },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(
      cookSceneSchema.safeParse({
        action: 'custom',
        surface: 'clear',
        layers: [
          {
            object: 'drawing',
            shapes: [{ type: 'circle', cx: 30, cy: 0, r: 5, fill: '#ea7650' }],
            frames: [{ x: 50, y: 50 }],
          },
        ],
      }).success,
    ).toBe(false);
  });
});
