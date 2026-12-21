import { Eye, EyeOff } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import type { Timeline } from './hooks/useTimeline';
import type { Tool } from './types';
import { transform, type Visibility } from './drawingTools';
export function Layers({
  t,
  active,
  select,
  shown,
  set,
  tool,
}: {
  t: Timeline;
  active: keyof Visibility;
  select: (k: keyof Visibility) => void;
  shown: Visibility;
  set: (v: Visibility) => void;
  tool: Tool;
}) {
  const source = active === 'base' ? undefined : t.art[active];
  return (
    <>
      <div className="es-line es-layers">
        {(['base', 'body', 'ink'] as const).map((k, i) => {
          const label = ['Foto', 'Cuerpo', 'Expresión'][i],
            Icon = shown[k] ? Eye : EyeOff;
          return (
            <div key={k}>
              <Button
                disabled={k === 'base' && !t.art.base}
                aria-pressed={active === k}
                onClick={() => select(k)}
              >
                {label}
              </Button>
              <Button
                aria-label={(shown[k] ? 'Ocultar ' : 'Mostrar ') + label}
                onClick={() => set({ ...shown, [k]: !shown[k] })}
              >
                <Icon />
              </Button>
            </div>
          );
        })}
      </div>
      {tool === 'transform' && source && (
        <div className="es-line">
          {[
            'Girar −5°',
            'Girar +5°',
            'Más ancho',
            'Más fino',
            'Más alto',
            'Más bajo',
            'Ampliar',
            'Reducir',
          ].map((label, i) => (
            <Button
              key={label}
              onClick={() =>
                t.change({
                  [active]: transform(
                    source,
                    0,
                    0,
                    [-5, 5][i],
                    [1, 1, 1.08, 0.92, 1, 1, 1.08, 0.92][i],
                    [1, 1, 1, 1, 1.08, 0.92, 1.08, 0.92][i],
                  ),
                })
              }
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
