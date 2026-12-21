import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { useState } from 'react';
import { Eraser, FlipHorizontal, ImagePlus, Scissors } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { MediaPickerModal } from '../../components/ui/MediaPickerModal';
import { Toggle } from './Toggle';
import { base, canvas, copy, photo } from './canvas';
import { removeBackgroundFromBase } from './backgroundRemoval';
import { importMediaFromUrl } from './mediaImport';
import type { Timeline } from './hooks/useTimeline';
import type { Tool } from './types';

export const colors = [
  'oklch(22% .02 30)',
  'oklch(100% 0 0)',
  'oklch(70% .18 24)',
  'oklch(83% .14 80)',
  'oklch(72% .12 155)',
  'oklch(68% .13 250)',
  'oklch(72% .14 320)',
  'var(--accent)',
];

export function Materials({
  more,
  animate,
  t,
  tool,
  pick,
  color,
  tint,
  size,
  width,
  layer: key,
  onion,
  skin,
  next,
  show,
}: {
  more: boolean;
  animate: boolean;
  t: Timeline;
  tool: Tool;
  pick: (v: Tool) => void;
  color: string;
  tint: (v: string) => void;
  size: number;
  width: (v: number) => void;
  layer: 'ink' | 'body';
  onion: boolean;
  skin: (v: boolean) => void;
  next: boolean;
  show: (v: boolean) => void;
}) {
  const { art, change } = t;
  const isBase = tool === 'move' || tool === 'cut';
  const [error, report] = useState('');
  const [importing, setImporting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tolerance, setTolerance] = useState(38);

  return (
    <div>
      <div className="es-line es-colors">
        <input type="color" aria-label="Color personalizado" onChange={(e) => tint(e.target.value)} />
        {colors.map((c) => (
          <Button
            key={c}
            aria-label={'Color ' + c}
            aria-pressed={color === c}
            onClick={(e) => {
              tint(c.startsWith('var') ? getComputedStyle(e.currentTarget).getPropertyValue('--accent') : c);
              if (!['bucket', 'oval', 'line'].includes(tool)) pick('brush');
            }}
          >
            <i style={{ background: c }} />
          </Button>
        ))}
      </div>

      <div className="es-line">
        <span>Grosor</span>
        {[3, 8, 16, 30].map((n) => (
          <Button key={n} aria-label={'Grosor ' + n} aria-pressed={size === n} onClick={() => width(n)}>
            <i
              style={{
                width: n * 0.6 + 3,
                height: n * 0.6 + 3,
                background: color,
              }}
            />
          </Button>
        ))}
        {more && (
          <>
            <Button
              aria-label="Voltear horizontal"
              title="Voltear horizontal"
              onClick={() =>
                change(
                  isBase
                    ? { base: base(copy(photo(art.base), true)) }
                    : { [key]: copy(art[key] ?? canvas(), true) },
                )
              }
            >
              <FlipHorizontal />
            </Button>
            <Button
              onClick={() => {
                change(isBase ? { base: undefined, linked: false } : { [key]: canvas() });
                pick('brush');
              }}
            >
              Limpiar {isBase ? 'imagen' : key === 'body' ? 'cuerpo' : 'tinta'}
            </Button>
          </>
        )}
      </div>

      <div className="es-line">
        <Button disabled={importing} onClick={() => setPickerOpen(true)}>
          <ImagePlus />
          {importing ? 'Importando…' : art.base ? 'Cambiar imagen / GIF' : 'Foto, sticker o GIF'}
        </Button>
        {animate && t.frames.length > 1 && (
          <>
            <Toggle active={onion} set={skin}>
              Papel cebolla
            </Toggle>
            {onion && (
              <Toggle active={next} set={show}>
                Siguiente
              </Toggle>
            )}
          </>
        )}
      </div>

      {error && <p role="alert">{error}</p>}

      {art.base && (
        <details className="pt-1 text-xs">
          <summary>Ajustes de imagen / fondo</summary>
          <div className="es-line">
            <Button
              aria-pressed={tool === 'cut'}
              onClick={() => pick(tool === 'cut' ? 'brush' : 'cut')}
            >
              <Scissors />
              {tool === 'cut' ? 'Dejar de borrar imagen' : 'Borrar partes con pincel'}
            </Button>
            <Button onClick={() => change({ base: removeBackgroundFromBase(art.base!, tolerance) })}>
              <Eraser />
              Quitar fondo
            </Button>
            {t.frames.length > 1 && (
              <Button onClick={() => t.transformAllBases((b) => removeBackgroundFromBase(b, tolerance))}>
                En todos ({t.frames.length})
              </Button>
            )}
          </div>
          <div className="es-line">
            <label>
              Tolerancia{' '}
              <ScaleSlider label="Tolerancia"
                min={10}
                max={95}
                step={2}
                value={tolerance}
                change={(next) => setTolerance(next)}
              />
            </label>
            {(['zoom', 'angle'] as const).map((k) => (
              <label key={k}>
                {k === 'zoom' ? 'Escala' : 'Giro'}{' '}
                <ScaleSlider label={k === 'zoom' ? 'Escala' : 'Giro'}
                  min={k === 'zoom' ? 0.1 : -180}
                  max={k === 'zoom' ? 4 : 180}
                  step={k === 'zoom' ? 0.05 : 1}
                  value={art.base![k]}
                  change={(next) => change({ base: { ...art.base!, [k]: next } })}
                />
              </label>
            ))}
            <Button onClick={() => change({ linked: !art.linked }, !art.linked)}>
              {art.linked ? 'Separar frame' : 'Usar en todos'}
            </Button>
          </div>
        </details>
      )}

      <MediaPickerModal
        open={pickerOpen}
        mode="inline-gif"
        onClose={() => setPickerOpen(false)}
        onSelect={async (payload) => {
          setPickerOpen(false);
          setImporting(true);
          report('');
          try {
            const { frames, fps } = await importMediaFromUrl(payload.url);
            if (frames.length > 1) {
              t.replaceFrames(frames, fps);
              pick('brush');
            } else if (frames[0]) {
              change({ base: frames[0] });
              pick(more ? 'move' : 'brush');
            }
          } catch {
            report('No se pudo importar ese archivo o GIF.');
          } finally {
            if (payload.url.startsWith('blob:')) URL.revokeObjectURL(payload.url);
            setImporting(false);
          }
        }}
      />
    </div>
  );
}
