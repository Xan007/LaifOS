import { useRef, useState } from 'react';
import { Camera, Link2, X } from 'lucide-react';
import { ProductImage } from '../../components/ui/ProductImage';
import { allowedImage } from '../../lib/mediaSafety';
import { Button, Input } from './Controls';

async function compressProductPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxEdge = 360;
    const ratio = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo procesar la imagen.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.8);
    if (webp.startsWith('data:image/webp') && webp.length <= 190_000) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', 0.8);
    if (jpeg.length <= 190_000) return jpeg;
    return canvas.toDataURL('image/jpeg', 0.65);
  } finally {
    bitmap.close();
  }
}

export function ProductPhotoField({
  name,
  value,
  onChange,
}: {
  name: string;
  value?: string;
  onChange: (next?: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [draftLink, setDraftLink] = useState('');
  const [error, setError] = useState('');

  async function handleFile(file?: File) {
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressProductPhoto(file);
      onChange(dataUrl);
      setLinkOpen(false);
    } catch {
      setError('No se pudo leer esa foto. Prueba con otra imagen.');
    }
  }

  function applyLink() {
    const trimmed = draftLink.trim();
    if (!trimmed) {
      setLinkOpen(false);
      return;
    }
    if (!/^https:\/\//i.test(trimmed) || !allowedImage(trimmed)) {
      setError('Usa un enlace HTTPS válido de imagen.');
      return;
    }
    setError('');
    onChange(trimmed);
    setDraftLink('');
    setLinkOpen(false);
  }

  return (
    <div className="product-photo-block">
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/*"
        aria-label="Subir foto del producto"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="product-photo-row">
        <ProductImage src={value} alt={name || 'Producto'} className="product-photo-preview" />
        <div className="product-photo-meta">
          <span className="field-label">Foto del producto (opcional)</span>
          <div className="product-photo-actions">
            <Button onClick={() => fileRef.current?.click()}>
              <Camera size={14} />
              {value ? 'Cambiar foto' : 'Subir foto'}
            </Button>
            <Button
              onClick={() => {
                setError('');
                setDraftLink(value && /^https:\/\//i.test(value) ? value : '');
                setLinkOpen((v) => !v);
              }}
            >
              <Link2 size={14} />
              Enlace
            </Button>
            {value && (
              <Button
                aria-label="Quitar foto"
                title="Quitar foto"
                onClick={() => {
                  setError('');
                  onChange(undefined);
                }}
              >
                <X size={14} />
              </Button>
            )}
          </div>
        </div>
      </div>

      {linkOpen && (
        <div className="product-photo-link-bar">
          <Input
            type="url"
            placeholder="https://ejemplo.com/producto.jpg"
            value={draftLink}
            onChange={(e) => {
              setDraftLink(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <Button variant="primary" onClick={applyLink}>
            Usar
          </Button>
        </div>
      )}

      {error && <p role="alert" className="product-photo-error">{error}</p>}
    </div>
  );
}
