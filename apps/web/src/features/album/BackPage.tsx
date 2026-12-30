import { Camera, CornerUpLeft, X } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Controls';
import type { Plan } from '../plans/types';

async function compress(file: File) {
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 860 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext('2d');
    if (!context) throw Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.6, 0.4]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= 190000) return url;
    }
    throw Error();
  } finally {
    image.close();
  }
}

export function BackPage({ plan, save }: { plan: Plan; save: (p: Plan) => void | Promise<boolean> }) {
  const [open, show] = useState(false);
  const [draft, set] = useState(plan.keepsake ?? {});
  const [busy, wait] = useState(false);
  const [error, report] = useState('');
  const close = () => {
    if (!busy) show(false);
  };
  async function upload(key: 'before' | 'after', file: File) {
    wait(true);
    report('');
    try {
      const url = await compress(file);
      set((d) => ({ ...d, [key]: url }));
    } catch {
      report('Prueba con otra foto más pequeña.');
    } finally {
      wait(false);
    }
  }
  async function submit() {
    wait(true);
    try {
      if ((await save({ ...plan, keepsake: draft })) === false) throw Error();
      show(false);
    } catch {
      report('No se pudo guardar. Inténtalo otra vez.');
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="back-link"
        onClick={() => {
          set(plan.keepsake ?? {});
          report('');
          show(true);
        }}
      >
        <CornerUpLeft size={14} />
        {plan.keepsake?.note || plan.keepsake?.idea || 'Reverso'}
      </button>
      {open && (
        <Modal open onClose={close} label="Reverso">
          <div className="memory">
            <header>
              <h2>{plan.title}</h2>
              <button aria-label="Cerrar" onClick={close}>
                <X size={18} />
              </button>
            </header>
            <label className="back-field">
              Lo que quiero conseguir
              <input
                maxLength={280}
                value={draft.idea ?? ''}
                onChange={(e) => set({ ...draft, idea: e.target.value })}
              />
            </label>
            <label className="back-field">
              Por dónde iba
              <textarea
                rows={3}
                maxLength={480}
                value={draft.note ?? ''}
                onChange={(e) => set({ ...draft, note: e.target.value })}
              />
            </label>
            <div className="back-photos">
              {(['before', 'after'] as const).map((key) => {
                const label = key === 'before' ? 'Idea' : 'Resultado';
                return (
                  <div key={key}>
                    {draft[key] ? (
                      <button
                        aria-label={'Quitar foto de ' + label}
                        onClick={() => set({ ...draft, [key]: undefined })}
                      >
                        <img src={draft[key]} alt={label} />
                        <X size={17} />
                      </button>
                    ) : (
                      <label>
                        <Camera size={20} />
                        {label}
                        <input
                          type="file"
                          disabled={busy}
                          className="sr-only"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void upload(key, file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
            {error && <p role="alert">{error}</p>}
            <Button variant="primary" disabled={busy} onClick={submit}>
              Guardar
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
