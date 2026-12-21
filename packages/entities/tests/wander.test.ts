import { expect, it } from 'vitest';
import { Body } from '../src/physics.ts';
import { Wander } from '../src/wander.ts';
const bounds = { width: 1280, height: 800, top: 56, dock: 0 };
it.each(['quiet', 'balanced', 'lively'] as const)(
  'waits for a pause in %s mode and still accepts manual climbs',
  (level) => {
    const body = new Body();
    const wander = new Wander(body);
    for (let i = 1; i <= 2800; i++) {
      wander.step(i * 64, 0.064, bounds, 72, level, 2000);
      body.advance(0.064, bounds, 72, false, false);
      if (wander.climbing) throw Error('Unexpected climb during activity');
    }
    wander.release(180000);
    body.drag(0.5, 1);
    wander.climb();
    wander.step(180016, 0.016, bounds, 72, level, 0);
    expect(wander.climbing).toBe(true);
  },
);
