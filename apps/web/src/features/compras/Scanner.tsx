import { useState } from 'react';
import { classifySodium, priceBookSchema, nutritionSchema, type PriceBookEntry } from '@laifos/core';
import { Button, Input } from './Controls';
import { ask } from './ask';
import { market } from './market';
import type { Controls } from './types';
type Detector = new () => { detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]> };
export function Scanner({
  initial,
  vault,
  data: { book },
  show,
  prefs,
}: Controls & { initial?: PriceBookEntry; show: (p: PriceBookEntry) => void }) {
  const [ean, set] = useState(initial?.ean ?? ''),
    [photo, preview] = useState(''),
    [message, say] = useState(''),
    [name, label] = useState(initial?.name ?? '');
  async function lookup(code: string) {
    try {
      say('Consultando Open Food Facts…');
      const r = await market<{ name?: string; nutrition: unknown }>(
        vault,
        'nutrition?ean=' + encodeURIComponent(code),
      );
      const p = r.items[0];
      if (!p) throw Error();
      const prev = book.find((x) => x.ean === code && x.store === prefs.preferredStore);
      show(
        priceBookSchema.parse({
          id: crypto.randomUUID(),
          name: name || p.name || code,
          store: prefs.preferredStore,
          ...prev,
          ean: code,
          nutrition: p.nutrition,
        }),
      );
    } catch {
      say('Sin ficha disponible. Revisa el código o usa la foto.');
    }
  }
  async function read(file?: File) {
    if (!file) return;
    try {
      preview('');
      const image = await createImageBitmap(file);
      try {
        const Detector = (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;
        const code =
          Detector &&
          (await new Detector().detect(image).catch(() => [])).find((x) => /^(?:\d{8}|\d{12,14})$/.test(x.rawValue))
            ?.rawValue;
        set(code ?? '');
        const canvas = document.createElement('canvas'),
          ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
        canvas.width = image.width * ratio;
        canvas.height = image.height * ratio;
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
        preview(canvas.toDataURL('image/jpeg', 0.9));
        say(code ? 'Código detectado. Confírmalo antes de buscar.' : 'Escribe el EAN o analiza la tabla de la foto.');
      } finally {
        image.close();
      }
    } catch {
      say('No pude leer la imagen. Prueba con otra.');
    }
  }
  async function analyze() {
    try {
      const result = (await ask(vault, '', photo)) as { name?: string; nutrition: unknown };
      const n = nutritionSchema.parse({
        ...(result.nutrition as object),
        source: 'ai_photo',
        updatedAt: new Date().toISOString(),
        healthVerdict: 'unknown',
      });
      n.healthVerdict = classifySodium(n.sodiumMgPer100g, n.sodiumMgPerServing);
      show(
        priceBookSchema.parse({
          id: crypto.randomUUID(),
          store: prefs.preferredStore,
          ...(ean ? book.find((x) => x.ean === ean && x.store === prefs.preferredStore) : undefined),
          name: name || result.name,
          ean: ean || undefined,
          nutrition: n,
        }),
      );
    } catch {
      say('Revisa el nombre y la configuración de Gemini. También puedes completar la ficha manualmente.');
    }
  }
  return (
    <>
      <label>
        Código de barras o tabla nutricional
        <input type="file" accept="image/*" capture="environment" onChange={(e) => read(e.target.files?.[0])} />
      </label>
      <Input placeholder="Nombre del producto" value={name} onChange={(e) => label(e.target.value)} />
      <Input placeholder="Código EAN" inputMode="numeric" value={ean} onChange={(e) => set(e.target.value)} />
      <Button disabled={!/^(?:\d{8}|\d{12,14})$/.test(ean)} onClick={() => lookup(ean)}>
        Consultar Open Food Facts
      </Button>
      <Button
        disabled={!name.trim() || name.length > 160 || (!!ean && !/^(?:\d{8}|\d{12,14})$/.test(ean))}
        onClick={() =>
          show(
            (ean && book.find((x) => x.ean === ean && x.store === prefs.preferredStore)) ||
              priceBookSchema.parse({
                id: crypto.randomUUID(),
                name,
                ean: ean || undefined,
                store: prefs.preferredStore,
              }),
          )
        }
      >
        Completar a mano
      </Button>
      <p role="status">{message}</p>
      {photo && (
        <>
          <img alt="Foto para enviar" src={photo} />
          <Button onClick={analyze}>Analizar foto con Gemini</Button>
        </>
      )}
    </>
  );
}
