import { Choice } from '../../components/ui/Choice';
import { Button } from '../../components/ui/Controls';
import { Toggle } from './Toggle';
import { guides } from './drawingTools';

export function DrawingExtraBar({
  enabled,
  enable,
  pattern,
  template,
  zoom,
  scale,
  pan,
  move,
  mirror,
  reflect,
  smooth,
  adjust,
}: {
  enabled: boolean;
  enable: (v: boolean) => void;
  pattern: number;
  template: (v: number) => void;
  zoom: number;
  scale: (v: number) => void;
  pan: boolean;
  move: (v: boolean) => void;
  mirror: boolean;
  reflect: (v: boolean) => void;
  smooth: number;
  adjust: (v: number) => void;
}) {
  return (
    <>
      <div className="es-line">
        <Toggle
          active={enabled}
          set={(v) => {
            enable(v);
            if (!pattern) template(1);
          }}
        >
          Plantilla guía
        </Toggle>
        <Choice
          label="Plantilla guía"
          value={enabled ? pattern : 0}
          items={guides.map((label, value) => ({ label, value }))}
          change={(value) => {
            template(value);
            enable(!!value);
          }}
        />
        {zoom > 1 && (
          <Button aria-pressed={pan} onClick={() => move(!pan)}>
            Desplazar lienzo
          </Button>
        )}
        {[1, 1.5, 2].map((n) => (
          <Button
            key={n}
            aria-pressed={zoom === n}
            onClick={() => {
              scale(n);
              move(false);
            }}
          >
            {n}×
          </Button>
        ))}
      </div>
      <div className="es-line">
        <Toggle active={mirror} set={reflect}>
          Espejo
        </Toggle>
        <label>
          Estabilizador
          <Choice
            label="Estabilizador"
            value={smooth}
            change={adjust}
            items={[0.12, 0.48, 0.87].map((value, i) => ({ value, label: ['Bajo', 'Medio', 'Alto'][i] }))}
          />
        </label>
      </div>
    </>
  );
}
