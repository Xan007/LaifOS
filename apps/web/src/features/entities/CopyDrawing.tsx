import { useState, useMemo } from 'react';
import { Copy, X } from 'lucide-react';
import { EntityState } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { ImageFrame } from './ImageFrame';
import { labels } from './types';
import { visible, canvas } from './canvas';
import type { Timeline } from './hooks/useTimeline';

export function CopyDrawing({ t, applied }: { t: Timeline; applied: () => void }) {
  const [open, show] = useState(false);
  const [selected, select] = useState(0);
  const choices = useMemo(
    () =>
      open
        ? EntityState.options.flatMap((state) =>
            (t.book[state]?.frames ?? []).flatMap(({ art }, index) =>
              state !== t.state && visible(art) ? [{ state, index, art }] : [],
            ),
          )
        : [],
    [open, t.book, t.state],
  );
  const current = choices[selected];
  const populated = open && visible(t.art);
  const body = current?.art.body;
  function apply(bodyOnly: boolean) {
    if (!current) return;
    t.copyDrawing(current.art, bodyOnly);
    applied();
    show(false);
  }
  return (
    <div className="es-line">
      <Button
        variant="quiet"
        onClick={() => {
          select(0);
          show(true);
        }}
      >
        <Copy />
        Copiar de otra animación
      </Button>
      {open && (
        <Modal open label="Copiar de otra animación" onClose={() => show(false)} compact>
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Copiar a {labels[t.state]}</h2>
              <Button variant="close" aria-label="Cerrar" onClick={() => show(false)}>
                <X size={18} />
              </Button>
            </div>
            {current ? (
              <>
                <p className="text-[var(--ink-soft)]">
                  Elige un dibujo. Puedes editar la copia sin cambiar el original.
                </p>
                <div className="flex max-h-[36dvh] flex-wrap gap-2 overflow-y-auto p-1">
                  {choices.map(({ state, index, art }, i) => (
                    <Button
                      key={state + index}
                      aria-pressed={i === selected}
                      onClick={() => select(i)}
                      className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-[var(--line)] p-2 text-xs aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--bg-inset)]"
                    >
                      <ImageFrame art={art} size={72} />
                      {labels[state]} {index + 1}
                    </Button>
                  ))}
                </div>
                {populated && (
                  <p className="text-[var(--ink-soft)]">
                    Se reemplazará el fotograma {t.index + 1} de {labels[t.state]}. Puedes deshacer el cambio.
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  {body && visible({ body, ink: canvas(), linked: false }) && (
                    <Button variant="quiet" onClick={() => apply(true)}>
                      Copiar solo el cuerpo
                    </Button>
                  )}
                  <Button variant="primary" onClick={() => apply(false)}>
                    {populated ? 'Reemplazar dibujo' : 'Copiar dibujo'}
                  </Button>
                </div>
              </>
            ) : (
              <p>
                Primero dibuja en otra animación. Luego podrás elegir aquí el dibujo que quieras usar como
                base.
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
