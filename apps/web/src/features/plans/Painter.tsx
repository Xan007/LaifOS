import { SegmentedControl, Chip, Button, IconButton } from '../../components/ui/Controls';
import { Eraser, Undo2 } from 'lucide-react';
import { Colors, Picker, Tone } from './Tools';
import type { Art, PaintTarget, Plan } from './model';
import { usePainter } from './hooks/usePainter';

export function Painter({
  plan,
  step,
  save,
  stamp,
}: {
  plan: Plan;
  step: PaintTarget;
  save: (art?: Art, source?: DOMRect) => void;
  stamp: (url: string) => void;
}) {
  const state = usePainter(plan, step, (art) => save(art, canvas.current?.getBoundingClientRect()));
  const {
    gif,
    setGif,
    reveal,
    search,
    open,
    tone,
    setTone,
    color,
    setColor,
    width,
    setWidth,
    erase,
    setErase,
    ready,
    marked,
    mark,
    saved,
    savedStamp,
    undo,
    setUndo,
    canvas,
    endStroke,
    size,
    switchMode,
    cover,
    check,
    context,
    snapshot,
    paint,
    finish,
  } = state;
  return (
    <div className="pl-painter" data-no-swipe="true">
      <div className="pl-pad">
        {reveal && gif && <img alt="" src={gif} />}
        <canvas
          aria-label="Lienzo"
          width={size}
          height={size}
          ref={canvas}
          style={{ color }}
          onPointerDown={paint}
          onPointerMove={paint}
          onLostPointerCapture={endStroke}
        />
      </div>
      <SegmentedControl aria-label="Modo de dibujo" className="pl-switch">
        <Chip aria-pressed={!reveal} onClick={() => switchMode(false)}>
          Pintar
        </Chip>
        <Chip aria-pressed={reveal} onClick={() => (gif ? switchMode(true) : open(true))}>
          Revelar GIF
        </Chip>
      </SegmentedControl>
      {reveal ? (
        <div className="flex justify-between gap-2">
          <Button onClick={() => open(true)}>Cambiar GIF</Button>
          <Button
            disabled={!ready}
            onClick={() => {
              snapshot();
              context().clearRect(0, 0, size, size);
              mark(true);
            }}
          >
            Mostrar todo
          </Button>
        </div>
      ) : (
        <>
          <Colors
            value={erase ? '' : color}
            choose={(c) => {
              setTone(undefined);
              setColor(c);
              setErase(false);
            }}
          />
          {tone !== undefined && (
            <Tone
              value={tone}
              set={(h) => {
                setTone(h);
                setColor('oklch(.62 .16 ' + h + ')');
                setErase(false);
              }}
            />
          )}
        </>
      )}
      <details className="pl-brush-settings">
        <summary>Grosor y herramientas</summary>
        <SegmentedControl aria-label="Grosor del pincel" className="pl-switch">
          {[6, 22, 50].map((n, i) => (
            <Chip
              key={n}
              aria-pressed={width === n && (reveal || !erase)}
              onClick={() => {
                setWidth(n);
                setErase(false);
              }}
            >
              {['Fino', 'Medio', 'Grueso'][i]}
            </Chip>
          ))}
          {!reveal && (
            <>
              <IconButton aria-label="Goma" aria-pressed={erase} onClick={() => setErase(!erase)}>
                <Eraser size={16} />
              </IconButton>
              <Button
                onClick={() => {
                  if (tone === undefined) {
                    setColor('oklch(.62 .16 180)');
                    setErase(false);
                  }
                  setTone(tone === undefined ? 180 : undefined);
                }}
              >
                Tono
              </Button>
            </>
          )}
        </SegmentedControl>
      </details>
      <div className="flex justify-between gap-2">
        <Button
          disabled={!undo.length}
          onClick={() => {
            context().putImageData(undo.at(-1)!, 0, 0);
            setUndo(undo.slice(0, -1));
            check();
            savedStamp(false);
          }}
        >
          <Undo2 size={15} />
          Deshacer
        </Button>
        <Button
          disabled={!ready}
          onClick={() => {
            snapshot();
            reveal ? cover() : context().clearRect(0, 0, size, size);
            mark(false);
            savedStamp(false);
          }}
        >
          Limpiar
        </Button>
        <Button className="pl-primary" disabled={!ready || !marked} onClick={finish}>
          Listo
        </Button>
      </div>
      {step.art && <Button className="w-full" onClick={() => save(undefined)}>Quitar relleno</Button>}
      {!reveal && marked && (
        <Button
          onClick={() => {
            stamp(canvas.current!.toDataURL());
            savedStamp(true);
          }}
        >
          {saved ? 'Trazo guardado' : 'Usar este trazo siempre'}
        </Button>
      )}
      {search && (
        <Picker
          choose={(url) => {
            setGif(url);
            switchMode(true);
          }}
          close={() => open(false)}
        />
      )}
    </div>
  );
}
