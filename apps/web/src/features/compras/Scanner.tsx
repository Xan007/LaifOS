import { useRef, useState } from 'react';
import { Camera, ScanBarcode, Search, FileSearch, Upload, ChevronRight } from 'lucide-react';
import { classifySodium, priceBookSchema, nutritionSchema, type PriceBookEntry } from '@laifos/core';
import { ProductImage } from '../../components/ui/ProductImage';
import { Button, Input } from './Controls';
import { ask } from './ask';
import { market } from './market';
import {
  hitSodiumMg,
  hitVerdict,
  safeHttpsUrl,
  scannerHitToPriceBook,
  type RawScannerHit,
} from './scannerOffHelpers';
import { verdicts, type Controls } from './types';

type Detector = new () => { detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]> };

export function Scanner({
  initial,
  vault,
  data: { book },
  show,
  prefs,
}: Controls & { initial?: PriceBookEntry; show: (p: PriceBookEntry) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [ean, set] = useState(initial?.ean ?? '');
  const [photo, preview] = useState('');
  const [message, say] = useState('');
  const [name, label] = useState(initial?.name ?? '');
  const [hits, setHits] = useState<RawScannerHit[]>([]);
  const [busy, setBusy] = useState(false);

  const hasDetector =
    typeof window !== 'undefined' && !!(window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;

  function openHit(hit: RawScannerHit, fallbackCode?: string) {
    const entry = scannerHitToPriceBook(hit, {
      fallbackName: name,
      fallbackCode,
      preferredStore: prefs.preferredStore,
      book,
    });
    if (!entry) {
      say('No se pudo abrir esta ficha de Open Food Facts. Prueba completar a mano.');
      return;
    }
    show(entry);
  }

  async function lookupByEan(code: string) {
    setBusy(true);
    setHits([]);
    try {
      say('Consultando Open Food Facts…');
      const r = await market<RawScannerHit>(vault, 'nutrition?ean=' + encodeURIComponent(code));
      const p = r.items[0];
      if (!p) throw Error();
      openHit(p, code);
    } catch {
      say('Sin ficha para ese código. Prueba buscar por nombre o usa la foto.');
    } finally {
      setBusy(false);
    }
  }

  async function lookupByName(query: string) {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setHits([]);
    try {
      say('Buscando en Open Food Facts…');
      const r = await market<RawScannerHit>(vault, 'nutrition?q=' + encodeURIComponent(q));
      if (!r.items.length) {
        say('Sin resultados por nombre. Prueba con un nombre más corto o el código EAN.');
      } else {
        setHits(r.items);
        say('');
      }
    } catch {
      say('No se pudo consultar Open Food Facts ahora. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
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
        if (code) set(code);
        const canvas = document.createElement('canvas');
        const ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
        canvas.width = image.width * ratio;
        canvas.height = image.height * ratio;
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
        preview(canvas.toDataURL('image/jpeg', 0.9));
        say(
          code
            ? `Código ${code} detectado. Confírmalo para buscar en Open Food Facts.`
            : 'Foto lista. Puedes analizar la tabla nutricional o buscar por nombre.',
        );
      } finally {
        image.close();
      }
    } catch {
      say('No pude leer la imagen. Prueba con otra.');
    }
  }

  async function analyze() {
    setBusy(true);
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
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      say(
        msg && msg !== 'Consulta cancelada.'
          ? `${msg} También puedes completar la ficha manualmente.`
          : msg === 'Consulta cancelada.'
            ? ''
            : 'Revisa el nombre y la configuración de IA en Ajustes. También puedes completar la ficha manualmente.',
      );
    } finally {
      setBusy(false);
    }
  }

  const validEan = /^(?:\d{8}|\d{12,14})$/.test(ean.trim());

  return (
    <div className="scanner-panel">
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Seleccionar o tomar foto de etiqueta"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="scanner-card">
        <h3>Etiqueta o código del producto</h3>
        <small>Toma una foto de la tabla nutricional o del código de barras para leerlo en un paso.</small>
        <Button variant="primary" className="scanner-capture-btn" onClick={() => fileRef.current?.click()}>
          <Camera size={18} />
          Tomar foto / Subir etiqueta
        </Button>
        {photo && (
          <div className="scanner-preview">
            <img alt="Vista previa de etiqueta" src={photo} />
            <div className="bar">
              <Button onClick={() => fileRef.current?.click()}>
                <Upload size={15} />
                Cambiar foto
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void analyze()}>
                <FileSearch size={15} />
                Analizar etiqueta
              </Button>
            </div>
          </div>
        )}
      </div>

      <details className="scanner-alt" open={Boolean(hits.length || validEan)}>
        <summary>O buscar por nombre o código EAN</summary>
        <div className="scanner-alt-body">
          <div className="bar">
            <Input
              placeholder="Nombre (ej. Crema de leche Alquería)"
              value={name}
              onChange={(e) => label(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim()) void lookupByName(name);
              }}
            />
            <Button disabled={!name.trim() || busy} onClick={() => void lookupByName(name)}>
              <Search size={15} />
              Buscar
            </Button>
          </div>
          {!!hits.length && (
            <div>
              {hits.map((h, i) => {
                const v = hitVerdict(h);
                const sodiumMg = hitSodiumMg(h);
                const thumb = safeHttpsUrl(h.imageThumbUrl) ?? safeHttpsUrl(h.imageUrl);
                return (
                  <Button key={(h.ean ?? h.code ?? h.name ?? '') + i} className="book-row compact" onClick={() => openHit(h)}>
                    <span className="off-row grow">
                      <ProductImage src={thumb} className="off-thumb" />
                      <span className="grow">
                        {h.name}
                        <span className="meta">
                          {h.brand && <span>{h.brand}</span>}
                          {h.quantityLabel && <span>{h.quantityLabel}</span>}
                          {sodiumMg != null && <span>{sodiumMg} mg sodio/100g</span>}
                          {v !== 'unknown' && <span className={'sodium ' + v}>{verdicts[v]}</span>}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={16} />
                  </Button>
                );
              })}
            </div>
          )}

          <div className="bar">
            <Input
              placeholder="Código EAN (ej. 7702001001234)"
              inputMode="numeric"
              value={ean}
              onChange={(e) => set(e.target.value)}
            />
            {hasDetector && (
              <Button
                title="Escanear código con cámara"
                aria-label="Escanear código con cámara"
                onClick={() => fileRef.current?.click()}
              >
                <ScanBarcode size={17} />
              </Button>
            )}
          </div>
          <div className="bar">
            <Button disabled={!validEan || busy} onClick={() => void lookupByEan(ean.trim())}>
              <Search size={15} />
              Buscar por EAN
            </Button>
            <Button
              disabled={!name.trim() || name.length > 160 || (!!ean.trim() && !validEan)}
              onClick={() =>
                show(
                  (ean.trim() && book.find((x) => x.ean === ean.trim() && x.store === prefs.preferredStore)) ||
                    priceBookSchema.parse({
                      id: crypto.randomUUID(),
                      name: name.trim(),
                      ean: ean.trim() || undefined,
                      store: prefs.preferredStore,
                    }),
                )
              }
            >
              Completar a mano
            </Button>
          </div>
        </div>
      </details>

      {message && <p role="status">{message}</p>}
    </div>
  );
}
