import { Circle, Minus, Scaling } from 'lucide-react';
import { Brush, Eraser, Scissors, Move, PaintBucket, Pipette, Undo2, Redo2 } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import type { Tool } from './types';
import type { Timeline } from './hooks/useTimeline';

const tools = [
  ['brush', 'Pincel', Brush],
  ['erase', 'Borrar tinta', Eraser],
  ['bucket', 'Rellenar', PaintBucket],
  ['sample', 'Cuentagotas', Pipette],
  ['oval', 'Círculo / Óvalo', Circle],
  ['line', 'Línea recta', Minus],
  ['transform', 'Transformar capa', Scaling],
  ['move', 'Mover imagen', Move],
  ['cut', 'Borrar imagen', Scissors],
] as const;

export function BrushBar({
  t,
  tool,
  pick,
  more,
  toggle,
}: {
  t: Timeline;
  tool: Tool;
  pick: (id: Tool) => void;
  more: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <div className="es-line">
        {tools.slice(0, 3).map(([id, label, Icon]) => (
          <Button
            key={id}
            title={label}
            aria-label={label}
            aria-pressed={tool === id}
            onClick={() => pick(id)}
          >
            <Icon />
            {id === 'brush' ? 'Pincel' : id === 'erase' ? 'Borrar' : null}
          </Button>
        ))}
        <Button aria-label="Deshacer" disabled={!t.current.past.length} onClick={() => t.history()}>
          <Undo2 />
        </Button>
        <Button aria-label="Rehacer" disabled={!t.current.future.length} onClick={() => t.history(true)}>
          <Redo2 />
        </Button>
        <Button aria-expanded={more} aria-pressed={more} onClick={toggle}>
          {more ? 'Menos' : 'Más'}
        </Button>
      </div>
      {more && (
        <div className="es-line">
          {tools.slice(3).map(
            ([id, label, Icon]) =>
              ((id !== 'cut' && id !== 'move') || t.art.base) && (
                <Button
                  key={id}
                  title={label}
                  aria-label={label}
                  aria-pressed={tool === id}
                  onClick={() => pick(id)}
                >
                  <Icon />
                </Button>
              ),
          )}
        </div>
      )}
    </>
  );
}
