import { useState } from 'react';
import { ChevronDown, Eye, EyeOff, PencilLine, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import type { EntityProfile } from '@laifos/entities';
import { fresh } from './types';

import { StarterGallery } from './StarterGallery';
import type { Starter } from '@laifos/entities';

type Props = {
  add: (key: Starter) => void;
  profiles: EntityProfile[];
  active: EntityProfile[];
  open: (p: EntityProfile) => void;
  toggle: (p: EntityProfile, show: boolean) => void;
  remove: (p: EntityProfile) => void;
  busy: boolean;
  error: string;
};
export function EntityList({ add, profiles, active, open, toggle, remove, busy, error }: Props) {
  const [expanded, expand] = useState(false);
  const visible = new Set(active.map((p) => p.id));
  return (
    <div className="border-b border-[var(--line)] pb-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {profiles.length === 0 ? (
          <Button
            disabled={busy}
            className="flex cursor-pointer items-center gap-2 rounded-xl py-2 font-medium"
            onClick={() => open(fresh())}
          >
            <PencilLine size={16} />
            Estudio de entidades
          </Button>
        ) : (
          <>
            <div>
              <h2 className="font-medium">Estudio de entidades</h2>
              <p className="text-xs text-[var(--ink-soft)]">
                {active.length} de {profiles.length} en pantalla
              </p>
            </div>
            <Button variant="quiet" className="flex items-center gap-1" disabled={busy} onClick={() => open(fresh())}>
              <Plus size={14} />
              Nueva entidad
            </Button>
          </>
        )}
      </div>
      {profiles.map((p) => {
        const shown = visible.has(p.id);
        const Icon = shown ? Eye : EyeOff;
        return (
          <div key={p.id} className="flex items-center justify-between gap-2 pt-2">
            <Button
              disabled={busy}
              onClick={() => open(p)}
              aria-label={'Editar ' + p.name}
              className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-xl text-left"
            >
              <PencilLine size={15} className="shrink-0" />
              <span className="truncate">{p.name}</span>
            </Button>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="quiet"
                disabled={busy}
                className="flex shrink-0 items-center gap-2"
                aria-label={(shown ? 'Pausar ' : 'Mostrar ') + p.name}
                aria-pressed={shown}
                onClick={() => toggle(p, !shown)}
              >
                <Icon size={15} />
                {shown ? 'Visible' : p.active ? 'Oculta hoy' : 'En pausa'}
              </Button>
              <IconButton
                disabled={busy}
                aria-label={'Eliminar ' + p.name}
                title={'Eliminar ' + p.name}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-40"
                onClick={() => remove(p)}
              >
                <Trash2 size={15} />
              </IconButton>
            </div>
          </div>
        );
      })}
      {profiles.length > 0 && (
        <Button
          variant="quiet"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
          className="mt-2 flex min-h-11 items-center gap-2"
        >
          <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} />
          Ver garabatos
        </Button>
      )}
      {(!profiles.length || expanded) && <StarterGallery choose={add} busy={busy} label="Añadir" />}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
