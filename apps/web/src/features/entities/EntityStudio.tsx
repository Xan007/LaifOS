import { useState, useMemo, useLayoutEffect } from 'react';
import { EntityState, type EntityProfile } from '@laifos/entities';
import { ArrowLeft, Check, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import type { DrawingStore } from './project';
import { StarterGallery } from './StarterGallery';
import { starterStates, type Starter } from '@laifos/entities';
import { labels, type Book } from './types';
import { saveBook } from './project';
import { visible } from './canvas';
import { Drawing } from './Drawing';
import { Personality } from './Personality';
import { TimelineView } from './TimelineView';
import { useTimeline } from './hooks/useTimeline';
import './studio.css';
export function EntityStudio({
  repo,
  useBase,
  initial,
  original,
  close,
  dirty,
  onDelete,
}: {
  repo: DrawingStore;
  useBase?: (key: Starter) => void;
  dirty?: { current: boolean };
  initial: EntityProfile;
  original: Book;
  close: (saved?: EntityProfile) => void;
  onDelete?: () => void;
}) {
  const [profile, set] = useState(initial),
    [page, tab] = useState<'draw' | 'animate' | 'settings'>('draw');
  const animate = page === 'animate';
  const [busy, wait] = useState(false),
    [error, report] = useState('');
  const t = useTimeline(original);
  useLayoutEffect(() => {
    if (dirty)
      dirty.current =
        (!initial.clips.idle && !!original.idle) ||
        profile !== initial ||
        EntityState.options.some((key) => t.book[key] !== original[key]);
  }, [dirty, profile, initial, t.book, original]);
  const drawn = useMemo(
    () => EntityState.options.filter((s) => t.book[s]?.frames.some((f) => visible(f.art))),
    [t.book],
  );

  useLayoutEffect(() => {
    function clear() {
      for (const seq of Object.values(t.book))
        for (const frame of seq.frames) {
          for (const art of [frame.art, ...frame.past, ...frame.future]) {
            art.ink.width = 0;
            if (art.body) art.body.width = 0;
            if (art.base) art.base.image.width = 0;
          }
        }
      document.querySelectorAll<HTMLCanvasElement>('.es canvas').forEach((c) => {
        c.width = 0;
      });
    }
    repo.signal.addEventListener('abort', clear);
    return () => repo.signal.removeEventListener('abort', clear);
  }, [repo, t.book]);
  async function save() {
    wait(true);
    report('');
    try {
      const dialogues = profile.dialogues.map((d) => ({
        ...d,
        lines: d.lines.map((l) => l.trim()).filter(Boolean),
      }));
      const saved = await saveBook(
        repo,
        { ...profile, hiddenUntil: undefined, dialogues },
        t.book,
        original,
      );
      close(saved);
    } catch (e) {
      report(
        e instanceof RangeError
          ? 'La animación pesa demasiado. Prueba con menos frames.'
          : e instanceof Error && /^(Dibuja|Elige)/.test(e.message)
            ? e.message
            : 'No se pudo guardar. Revisa el espacio disponible e inténtalo otra vez.',
      );
      wait(false);
    }
  }
  return (
    <fieldset className="es" data-page={page} disabled={busy}>
      <div className="es-line es-heading">
        <Button aria-label="Volver sin guardar" onClick={() => close()}>
          <ArrowLeft />
        </Button>
        <h1 className="min-w-0 flex-1 truncate">
          {initial.clips.idle ? 'Editar ' + initial.name : 'Nueva entidad'}
        </h1>
        {onDelete && (
          <Button
            variant="quiet"
            aria-label={'Eliminar ' + initial.name}
            title="Eliminar entidad"
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        )}
        <Button variant="primary" onClick={save}>
          <Check />
          {busy ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
      {useBase &&
        !initial.clips.idle &&
        !original.idle &&
        profile === initial &&
        !drawn.length &&
        page === 'draw' && <StarterGallery choose={useBase} busy={busy} />}
      {error && <p role="alert">{error}</p>}
      <div className="es-line es-tabs">
        <Button
          aria-pressed={page === 'draw'}
          onClick={() => {
            if (t.index || t.state !== 'idle') t.switchState('idle');
            tab('draw');
          }}
        >
          Dibujar
        </Button>
        <Button aria-pressed={animate} onClick={() => tab('animate')}>
          Animar
        </Button>
        <Button aria-pressed={page === 'settings'} onClick={() => tab('settings')}>
          Personalidad
        </Button>
      </div>
      {page === 'settings' ? (
        <Personality value={profile} set={set} />
      ) : (
        <>
          {animate && (
            <div className="es-line es-states">
              {EntityState.options
                .filter((s) => starterStates.some((state) => s === state) || !!t.book[s])
                .map((s) => (
                  <Button key={s} aria-pressed={t.state === s} onClick={() => t.switchState(s)}>
                    {drawn.includes(s) && <b aria-label="Con dibujo" />}
                    {labels[s]}
                  </Button>
                ))}
            </div>
          )}
          <div className={animate ? 'es-grid' : 'es-simple'}>
            <Drawing t={t} animate={animate} />
            {animate && <TimelineView key={t.state} t={t} profile={profile} />}
          </div>
        </>
      )}
    </fieldset>
  );
}
