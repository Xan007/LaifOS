import { paintVectors, drawing, type EncryptedRepo } from '@laifos/core';
import { EntityProfile, EntityState } from '@laifos/entities';
import { frame, copy, canvas } from './canvas';
import { fresh, type Book } from './types';
import { openBook, saveBook } from './project';

function paintOnFrame(
  frames: ReturnType<typeof frame>[],
  index: number,
  a: Record<string, unknown>,
  creating: boolean,
) {
  while (frames.length <= index && frames.length < 63) {
    frames.push(frame());
  }
  const current = frames[index];
  if (!current) {
    throw new Error(`El índice de fotograma ${index} está fuera de rango (0..62).`);
  }
  const key = a.layer === 'body' ? 'body' : 'ink';
  const art = { ...current.art, linked: false };
  const layer = art[key] ? copy(art[key]) : canvas();
  const commands = drawing(256).parse(a);
  if (creating && !commands.shapes && !commands.strokes) {
    commands.shapes = [
      { kind: 'ellipse', x: 128, y: 149, rx: 87, ry: 81, fillColor: '#99b596' },
      ...[99, 157].map((x) => ({ kind: 'circle' as const, x, y: 141, radius: 8, fillColor: '#29382c' })),
    ];
  }
  paintVectors(layer.getContext('2d')!, commands, 256);
  art[key] = layer;
  frames[index] = frame(art);
}

export async function editAnimation(repo: EncryptedRepo, name: string, a: Record<string, unknown>) {
  const creating = name === 'createEntity';
  const profile = creating ? ({ ...fresh(), ...a } as EntityProfile) : EntityProfile.parse(a.profile);
  const original: Book = creating ? {} : await openBook(repo, profile);
  const state = EntityState.parse(a.state ?? 'idle');
  const seq = original[state] ?? { frames: [frame()], fps: 6, loop: true };
  const frames = !original[state] && a.operation === 'add' ? [] : seq.frames.slice();
  const index = Math.max(0, Math.min(62, Math.floor(Number(a.index ?? 0))));
  const hasDrawing = Boolean(a.shapes || a.strokes || a.clear || a.background);

  if (name === 'manage_entity_animation') {
    const operation = a.operation ?? (hasDrawing ? 'settings' : undefined);
    switch (operation) {
      case 'add': {
        if (frames.length >= 63) throw new Error('Máximo 63 fotogramas por estado.');
        const insertAt = a.index === undefined ? frames.length : Math.min(index, frames.length);
        frames.splice(insertAt, 0, frame());
        if (hasDrawing) paintOnFrame(frames, insertAt, a, false);
        break;
      }
      case 'delete': {
        if (!frames[index]) {
          throw new Error(`El fotograma ${index} no existe en «${state}» (hay ${frames.length}).`);
        }
        if (frames.length === 1 && state === 'idle') {
          throw new Error('El estado «idle» debe tener al menos 1 fotograma.');
        }
        frames.splice(index, 1);
        break;
      }
      case 'move': {
        const current = frames[index];
        if (!current) {
          throw new Error(`El fotograma ${index} no existe en «${state}» (hay ${frames.length}).`);
        }
        if (typeof a.to !== 'number') {
          throw new Error('La operación move requiere el parámetro numérico "to".');
        }
        const target = Math.max(0, Math.min(frames.length - 1, Math.floor(a.to)));
        frames.splice(index, 1);
        frames.splice(target, 0, current);
        break;
      }
      case 'duplicate': {
        if (frames.length >= 63) throw new Error('Máximo 63 fotogramas por estado.');
        const source = frames[index];
        if (!source) {
          throw new Error(`El fotograma ${index} no existe en «${state}» (hay ${frames.length}).`);
        }
        const insertAt = index + 1;
        frames.splice(insertAt, 0, frame({ ...source.art }));
        if (hasDrawing) paintOnFrame(frames, insertAt, a, false);
        break;
      }
      case 'copy_from': {
        const fromState = EntityState.parse(a.fromState ?? 'idle');
        const fromSeq = original[fromState];
        const fromIndex = Math.max(0, Math.min(62, Math.floor(Number(a.fromIndex ?? 0))));
        const source = fromSeq?.frames[fromIndex];
        if (!source) {
          throw new Error(`El fotograma origen ${fromState}[${fromIndex}] no existe.`);
        }
        while (frames.length <= index && frames.length < 63) frames.push(frame());
        frames[index] = frame({
          ink: copy(source.art.ink),
          base: source.art.base && { ...source.art.base, image: copy(source.art.base.image) },
          body: source.art.body ? copy(source.art.body) : undefined,
          linked: false,
        });
        if (hasDrawing) paintOnFrame(frames, index, a, false);
        break;
      }
      case 'delete_state': {
        if (state === 'idle') {
          throw new Error('No se puede borrar el estado principal «idle».');
        }
        frames.length = 0;
        break;
      }
      case 'settings': {
        if (hasDrawing) paintOnFrame(frames, index, a, false);
        break;
      }
      default:
        throw new Error(
          'Operación no válida. Usa add, duplicate, move, delete, copy_from, delete_state o settings.',
        );
    }
  } else {
    paintOnFrame(frames, index, a, creating);
  }

  const book = {
    ...original,
    [state]: { frames, fps: Number(a.fps ?? seq.fps), loop: Boolean(a.loop ?? seq.loop) },
  };
  if (!frames.length) delete book[state];
  return saveBook(repo, profile, book, original, false);
}
