import { useId, useState } from 'react';
import { campusLinkSchema, type CampusLink } from '@laifos/core';
import { Button, Chip, Input } from '../../components/ui/Controls';
import { TodaySheet } from '../today/TodaySheet';
import { normalizeCampusUrl } from './campusSchedule';

const LINK_SUGGESTIONS = ['SIAU', 'Campus virtual', 'Correo', 'Biblioteca'] as const;

export function CampusLinkSheet({
  initial,
  existing,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  initial: CampusLink;
  existing: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (link: CampusLink) => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
}) {
  const formId = useId();
  const [title, setTitle] = useState(initial.title);
  const [url, setUrl] = useState(initial.url);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const normalized = normalizeCampusUrl(url);
    const parsed = campusLinkSchema.safeParse({ id: initial.id, title, url: normalized });
    if (!parsed.success) {
      if (!title.trim()) setError('Ponle nombre al enlace.');
      else setError('Usa un enlace HTTPS válido (sin usuario ni contraseña).');
      return;
    }
    const ok = await onSave(parsed.data);
    if (ok) onClose();
  }

  return (
    <TodaySheet title={existing ? 'Editar enlace' : 'Nuevo enlace rápido'} close={() => { if (!busy) onClose(); }}
      footer={(
        <div className="app-sheet-actions">
          {existing && onDelete && (
            <Button
              variant={confirmDelete ? 'danger' : 'quiet'}
              disabled={busy}
              className="app-sheet-actions-start"
              onClick={async () => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                const ok = await onDelete();
                if (ok) onClose();
              }}
            >
              {confirmDelete ? 'Confirmar borrado' : 'Borrar'}
            </Button>
          )}
          <Button variant="quiet" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>Guardar</Button>
        </div>
      )}
    >
      <form id={formId} className="grid min-w-0 gap-4" onSubmit={(e) => { void handleSubmit(e); }}>
        {!existing && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sugerencias">
            {LINK_SUGGESTIONS.map((suggestion) => (
              <Chip
                key={suggestion}
                aria-pressed={title.trim().toLowerCase() === suggestion.toLowerCase()}
                className="min-h-8 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                onClick={() => { setTitle(suggestion); setError(''); }}
              >
                {suggestion}
              </Chip>
            ))}
          </div>
        )}

        <label className="grid gap-1 text-xs font-medium text-[var(--ink-soft)]">
          Nombre
          <Input
            autoFocus
            className="today-field"
            required
            placeholder="Ej. SIAU"
            maxLength={100}
            value={title}
            onChange={(e) => { setTitle(e.target.value); setError(''); }}
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-[var(--ink-soft)]">
          Enlace
          <Input
            className="today-field"
            required
            inputMode="url"
            placeholder="Ej. siau.universidad.edu.co"
            maxLength={2048}
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(''); }}
          />
          <span className="text-[11px] font-normal text-[var(--ink-soft)]">
            Si no escribes https:// lo agregamos automáticamente.
          </span>
        </label>

        {error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>}
      </form>
    </TodaySheet>
  );
}
