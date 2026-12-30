import { useRef, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import type { ShoppingItem } from '@laifos/core';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from './Controls';
import { extractReceiptFromPhoto, RECEIPT_PHOTO_PROMPT, type ReceiptExtractedItem } from './ask';
import { readResizedPhotoDataUrl } from './compareHelpers';
import { normalized } from './presentation';
import type { Vault } from './types';

function significantTokens(text: string): string[] {
  return normalized(text)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

export function matchReceiptItemsToCart(
  receiptItems: readonly ReceiptExtractedItem[],
  cartItems: readonly ShoppingItem[],
): Record<string, number> {
  const matched: Record<string, number> = {};
  const usedReceiptIdx = new Set<number>();

  for (const cartItem of cartItems) {
    const targetNorm = normalized(cartItem.name);
    const targetTokens = significantTokens(cartItem.name);
    let bestIdx = -1;
    let bestScore = 0;

    receiptItems.forEach((rec, idx) => {
      if (usedReceiptIdx.has(idx)) return;
      const recNorm = normalized(rec.name);
      if (recNorm === targetNorm || recNorm.includes(targetNorm) || targetNorm.includes(recNorm)) {
        bestIdx = idx;
        bestScore = 100;
        return;
      }
      if (bestScore >= 100 || targetTokens.length === 0) return;
      const recTokens = new Set(significantTokens(rec.name));
      let overlap = 0;
      for (const tok of targetTokens) {
        if (recTokens.has(tok)) overlap += 1;
      }
      const score = overlap > 0 ? overlap / Math.max(targetTokens.length, recTokens.size) : 0;
      if (score >= 0.45 && score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    if (bestIdx >= 0) {
      usedReceiptIdx.add(bestIdx);
      matched[cartItem.id] = receiptItems[bestIdx]!.priceCop;
    }
  }
  return matched;
}

export function ReceiptScanBlock({
  vault,
  proactiveAi,
  cartItems,
  onApplyPrices,
}: {
  vault?: Vault;
  proactiveAi?: boolean;
  cartItems: readonly ShoppingItem[];
  onApplyPrices: (matched: Record<string, number>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState('');
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function analyze(dataUrl: string) {
    setBusy(true);
    setStatus('');
    try {
      const result = await extractReceiptFromPhoto(vault, dataUrl);
      if (!result.items.length) {
        setStatus('No detectamos precios claros en la foto. Puedes escribirlos manualmente abajo.');
        return;
      }
      const matched = matchReceiptItemsToCart(result.items, cartItems);
      const count = Object.keys(matched).length;
      if (count === 0) {
        setStatus(`Leímos ${result.items.length} líneas del recibo, pero no coincidieron con los nombres del carrito.`);
        return;
      }
      onApplyPrices(matched);
      setPhoto('');
      setStatus(
        count === 1
          ? 'Cargamos 1 precio real desde el recibo. Revísalo antes de confirmar.'
          : `Cargamos ${count} precios reales desde el recibo. Revísalos antes de confirmar.`,
      );
    } catch (err) {
      setStatus(err instanceof Error && err.message ? err.message : 'No pudimos leer el recibo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    try {
      const dataUrl = await readResizedPhotoDataUrl(file);
      setPhoto(dataUrl);
      setShowDisclosure(!proactiveAi);
      setStatus('');
    } catch {
      setStatus('No pudimos abrir esa imagen.');
    }
  }

  return (
    <div className="receipt-scan-block">
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Subir foto del recibo de compra"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {!photo && (
        <Button className="receipt-scan-trigger" disabled={busy} onClick={() => fileRef.current?.click()}>
          <ReceiptText size={15} />
          Escanear recibo
        </Button>
      )}
      {photo && (
        <div className="scanner-preview">
          <img alt="Vista previa del recibo" src={photo} />
          <Button className="review" onClick={() => setShowDisclosure((v) => !v)}>
            {showDisclosure ? 'Ocultar qué se enviará' : 'Ver qué se enviará'}
          </Button>
          {showDisclosure && <small>{RECEIPT_PHOTO_PROMPT}</small>}
          <div className="bar">
            <Button disabled={busy} onClick={() => { setPhoto(''); setStatus(''); }}>
              Cancelar
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void analyze(photo)}>
              {busy ? 'Leyendo recibo…' : 'Leer precios con IA'}
            </Button>
          </div>
        </div>
      )}
      {busy && <Skeleton kind="ai-thinking" immediate label="Leyendo precios del recibo…" />}
      {status && <small role="status">{status}</small>}
    </div>
  );
}
