/// <reference lib="dom" />
import { afterEach, expect, it, vi } from 'vitest';
import { createCanvas, loadImage, Image } from '@napi-rs/canvas';
import {
  EntityProfile,
  RuntimeEngine,
  StarterProject,
  starterSequence,
  starterStates,
  blobIds,
} from '../src/index.ts';
import { starterBook } from '../../../apps/web/src/features/entities/starterBook.ts';
import { openBook, saveBook, type DrawingStore } from '../../../apps/web/src/features/entities/project.ts';

afterEach(() => vi.unstubAllGlobals());

for (const key of ['trazos', 'mote'] as const) {
  it(key + ' has four deterministic, distinct drawings per animation on both layers', () => {
    expect(starterStates).toEqual(['idle', 'walk', 'happy', 'sleep']);
    const data = Object.fromEntries(starterStates.map((state) => [state, starterSequence(key, state)]));
    const book = StarterProject.parse(data);
    for (const state of starterStates) {
      const sequence = book[state]!;
      expect(sequence).toEqual(starterSequence(key, state));
      expect(sequence.frames).toHaveLength(4);
      for (const frame of sequence.frames) {
        const contour = frame.body[0].points;
        expect(contour.length).toBeGreaterThan(25);
        const [x, y] = contour[0];
        const [u, v] = contour.at(-1)!;
        expect(Math.hypot(u - x, v - y)).toBeLessThan(10);
      }
      expect(new Set(sequence.frames.map((frame) => JSON.stringify(frame))).size).toBe(4);
    }
  });
  it(
    key + ' compiles transparent WebP strips and reopens separate editable layers with fresh IDs',
    async () => {
      vi.stubGlobal('document', { createElement: () => createCanvas(256, 256) });
      vi.stubGlobal('Image', Image);
      const blobs = new Map<string, Uint8Array>();
      const store: DrawingStore = {
        signal: new AbortController().signal,
        async putBlob(id, bytes) {
          expect(blobs.has(id)).toBe(false);
          blobs.set(id, bytes.slice());
        },
        async getBlob(id) {
          return blobs.get(id)!.slice();
        },
      };
      async function add() {
        const { initial, original } = starterBook(key);
        return EntityProfile.parse(await saveBook(store, initial, original, {}));
      }
      const a = await add(),
        b = await add();
      expect(a.id).not.toEqual(b.id);
      expect(blobIds([a, b])).toHaveLength(16);
      const book = await openBook(store, a);
      for (const state of starterStates) {
        const clip = a.clips[state]!;
        const bytes = blobs.get(clip.spriteBlobId)!;
        expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WEBP');
        const image = await loadImage(Buffer.from(bytes));
        expect([image.width, image.height]).toEqual([1024, 256]);
        const ctx = createCanvas(1024, 256).getContext('2d');
        ctx.drawImage(image, 0, 0);
        for (const [i, { art }] of book[state]!.frames.entries()) {
          const pixels = ctx.getImageData(i * 256, 0, 256, 256).data;
          expect(pixels[3]).toBe(0);
          expect(pixels.some((v, n) => n % 4 === 3 && v > 128)).toBe(true);
          expect(art.body).not.toBe(art.ink);
          for (const layer of [art.body!, art.ink])
            expect(
              layer
                .getContext('2d')!
                .getImageData(0, 0, 256, 256)
                .data.some((v) => v > 0),
            ).toBe(true);
        }
      }
    },
  );
}

it('keeps pointer tracking direct, stretches with speed, settles, and respects reduced motion', () => {
  const bounds = { width: 390, height: 844, top: 48, dock: 88 };
  function pull(key: 'trazos' | 'mote', speed: number) {
    const { initial } = starterBook(key);
    const engine = new RuntimeEngine(initial);
    engine.drag(0.5, 0.5, speed, 0);
    const pose = engine.tick(32, bounds);
    expect(pose.x).toBe(159);
    const stretch = Number(pose.transform.match(/matrix\(([^,]+)/)?.[1]);
    for (let i = 0; i < 90; i++) engine.tick(16, bounds);
    expect(engine.tick(16, bounds).transform).not.toContain('matrix');
    engine.drag(0.6, 0.5, 900, 0);
    expect(engine.tick(16, bounds, true).transform).toBe('scaleX(1)');
    return stretch;
  }
  vi.stubGlobal('document', { createElement: () => createCanvas(256, 256) });
  expect(pull('mote', 900)).toBeGreaterThan(pull('trazos', 900));
  expect(pull('trazos', 900)).toBeGreaterThan(pull('trazos', 100));
});
