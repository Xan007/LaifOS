import { expect, it } from 'vitest';
import { RuntimeEngine, PetWorld, behaviors } from '../src/index.ts';
import { displayLine, Speech } from '../src/speech.ts';
import { profile, pc } from './runtime-collisionFixtures.ts';

it('repairs complete encoding errors without damaging adjacent Unicode', () => {
  expect(displayLine('Â¿QuÃ© tal?  mañana 🐾')).toBe('¿Qué tal? mañana 🐾');
  expect(displayLine('¡Hola! ðŸ˜€ â€” café')).toBe('¡Hola! 😀 — café');
  expect(displayLine('Ângela, São Paulo, 中文, e\u0301')).toBe('Ângela, São Paulo, 中文, é');
  const speech = new Speech();
  const line = '¿Y si vamos a ver qué hay arriba?';
  speech.show(line, 50, 0);
  expect(speech.current(10)).toBe(line);
  expect(speech.show(line, 50, 20)).toBe(false);
  expect(speech.show(line, 50, 90)).toBe(true);
});

it('speaks again on a quiet desktop and stays silent while typing', () => {
  const world = new PetWorld(() => 0.9);
  world.behavior = behaviors.live;
  const e = new RuntimeEngine({ ...profile, movementMode: 'perch' });
  e.desktop = true;
  e.behavior = world.behavior;
  const update = (now: number) => world.update(e, 100, 728, 72, false, now, true, false);
  e.tick(13000, pc);
  update(13000);
  const first = e.tick(0, pc).line;
  expect(first).toBeTruthy();
  e.tick(150000, pc);
  update(163000);
  expect(e.tick(0, pc).line).toBeTruthy();
  expect(e.tick(0, pc).line).not.toBe(first);
  e.handle({ type: 'journal:typing', payload: { active: true } });
  e.tick(150000, pc);
  update(313000);
  expect(e.tick(0, pc).line).toBe('');
});

it('starts a pair game on the desktop and stops when one pet sleeps', () => {
  const world = new PetWorld(() => 0);
  const a = new RuntimeEngine(profile), b = new RuntimeEngine(profile);
  a.desktop = b.desktop = true;
  for (const now of [1, 900, 1450]) {
    world.update(a, 100, 728, 72, false, now, true, false);
    world.update(b, 190, 728, 72, false, now, true, false);
  }
  expect(world.sceneFor(a)).toBe('play');
  b.sleeping = true;
  world.update(a, 100, 728, 72, false, 1500, true, false);
  expect(world.sceneFor(a)).toBe('');
});
