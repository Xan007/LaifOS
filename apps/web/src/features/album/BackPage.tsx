import { Camera, CornerUpLeft, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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

export function BackPageLink({ plan, onFlip }: { plan: Plan; onFlip: () => void }) {
  return (
    <button
      type="button"
      className="back-link"
      aria-label="Voltear al reverso"
      onClick={onFlip}
    >
      <CornerUpLeft size={14} />
      {plan.keepsake?.note || plan.keepsake?.idea || 'Reverso'}
    </button>
  );
}

export function BackPage({
  plan,
  open,
  onClose,
  save,
}: {
  plan: Plan;
  open: boolean;
  onClose: () => void;
  save: (p: Plan) => void | Promise<boolean>;
}) {
  const [draft, set] = useState(plan.keepsake ?? {});
  const [busy, wait] = useState(false);
  const [error, report] = useState('');

  useEffect(() => {
    if (open) {
      set(plan.keepsake ?? {});
      report('');
    }
  }, [open, plan.id, plan.keepsake]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || busy) return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      event.preventDefault();
      onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  const close = () => {
    if (!busy) onClose();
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
      onClose();
    } catch {
      report('No se pudo guardar. Inténtalo otra vez.');
    } finally {
      wait(false);
    }
  }

  return (
    <div className="pl-back-body">
      <header className="pl-note-head pl-back-head">
        <div className="min-w-0 flex-1">
          <h1>{plan.title}</h1>
          <small>Reverso de la tarjeta</small>
        </div>
        <Button type="button" className="pl-flip-back" disabled={busy} onClick={close}>
          <CornerUpLeft size={14} />
          Frente
        </Button>
      </header>
      <label className="back-field">
        Lo que quiero conseguir
        <input
          maxLength={280}
          placeholder="Una idea breve o intención..."
          value={draft.idea ?? ''}
          onChange={(e) => set({ ...draft, idea: e.target.value })}
        />
      </label>
      <label className="back-field">
        Por dónde iba
        <textarea
          rows={3}
          maxLength={480}
          placeholder="Notas, pendiente o dónde lo dejaste..."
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
                  type="button"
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
      {error && <p role="alert" className="pl-back-error">{error}</p>}
      <footer className="pl-back-actions">
        <Button type="button" disabled={busy} onClick={close}>
          Cancelar
        </Button>
        <Button type="button" className="pl-primary" disabled={busy} onClick={submit}>
          Guardar
        </Button>
      </footer>
    </div>
  );
}
