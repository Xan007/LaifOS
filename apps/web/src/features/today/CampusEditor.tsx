import { useState } from 'react';
import { ArrowUpRight, Pencil } from 'lucide-react';
import { campusLinkSchema, classSlotSchema, type Campus, type CampusLink, type ClassSlot } from '@laifos/core';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { days, weekday } from '../schedule/calendar';

type Schedule = Pick<Campus, 'classes' | 'links'>;
type Draft = CampusLink | ClassSlot;
type Action = 'save' | 'share' | 'withdraw';

function SlotForm({ initial, back, save, existing, busy }: {
  initial: Draft; back: () => void; save: (item?: Draft) => void; existing: boolean; busy: boolean;
}) {
  const [draft, set] = useState(initial);
  const [confirm, ask] = useState(false);
  const [error, report] = useState('');
  const link = 'url' in draft;
  return <form className="grid min-w-0 gap-3" onSubmit={event => {
    event.preventDefault();
    const result = link ? campusLinkSchema.safeParse(draft) : classSlotSchema.safeParse(draft);
    if (!result.success) return report(!draft.title.trim() ? 'Ponle un nombre.' : link
      ? 'Usa un enlace HTTPS sin usuario ni contraseña.' : 'Usa horas de 00:00 a 23:59 y termina después de empezar.');
    save(result.data);
  }}>
    <Input className="today-field" required placeholder={link ? 'Nombre del enlace' : 'Materia'} maxLength={100}
      value={draft.title} onChange={e => set({ ...draft, title: e.target.value })} />
    {link ? <Input className="today-field" required placeholder="Enlace HTTPS" inputMode="url" maxLength={2048}
      value={draft.url} onChange={e => set({ ...draft, url: e.target.value })} /> : <>
      <div className="when grid grid-cols-7">
        {days.map((day, i) => <Chip key={day} aria-pressed={draft.day === i} onClick={() => set({ ...draft, day: i })}>{day}</Chip>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['start', 'end'] as const).map(key => <label key={key}>{key === 'start' ? 'Inicio' : 'Fin'}
          <Input className="today-field" aria-label={key === 'start' ? 'Inicio' : 'Fin'} inputMode="numeric" maxLength={5}
            value={draft[key]} onFocus={event => event.target.select()} onChange={event => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
              set({ ...draft, [key]: digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits });
            }} /></label>)}
      </div>
      <Input className="today-field" placeholder="Salón" maxLength={100} value={draft.room} onChange={e => set({ ...draft, room: e.target.value })} />
      <Input className="today-field" placeholder="Profesor" maxLength={100} value={draft.teacher} onChange={e => set({ ...draft, teacher: e.target.value })} />
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap justify-end">
      {existing && <Button variant="quiet" disabled={busy} onClick={() => confirm ? save() : ask(true)}>{confirm ? 'Confirmar borrado' : 'Borrar'}</Button>}
      <Button variant="quiet" disabled={busy} onClick={back}>Volver</Button>
      <Button type="submit" variant="primary" disabled={busy}>Guardar</Button>
    </div>
  </form>;
}

export function CampusEditor({ campus, shared, today, busy, write }: {
  campus: Schedule; shared?: Campus; today: string; busy: boolean;
  write: (next: Schedule, action: Action) => Promise<boolean>;
}) {
  const [draft, edit] = useState<Draft>();
  const [preview, show] = useState<Schedule>();
  const { classes, links } = preview ?? campus;
  if (draft) return <SlotForm initial={draft} existing={[...classes, ...links].some(i => i.id === draft.id)}
    busy={busy} back={() => edit(undefined)} save={async item => {
      const next = { classes: classes.filter(i => i.id !== draft.id), links: links.filter(i => i.id !== draft.id) };
      if (item && 'url' in item) next.links.push(item);
      else if (item) next.classes.push(item);
      next.classes.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
      if (await write(next, 'save')) edit(undefined);
    }} />;
  return <>
    {preview && <p>El MCP podrá leer esta copia desde el servidor una vez sincronizada. Incluye estos datos y las direcciones completas de los enlaces.</p>}
    <section>
      <h3 className="mb-2 font-medium">Clases de la semana</h3>
      {!classes.length && <p className="text-[var(--ink-soft)]">Todavía no hay clases.</p>}
      {classes.map(slot => <Button key={slot.id} disabled={!!preview} onClick={() => edit(slot)}
        className="flex w-full items-center gap-3 border-b border-[var(--line)] py-3 text-left">
        <span className="w-8 capitalize text-[var(--ink-soft)]">{days[slot.day]}</span>
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block font-medium">{slot.title}</span>
          <span className="text-[var(--ink-soft)]">{[slot.start + '–' + slot.end, slot.room, slot.teacher].filter(Boolean).join(' / ')}</span>
        </span>
        {!preview && <Pencil size={14} />}
      </Button>)}
      {!preview && <Button variant="quiet" onClick={() => edit({ id: crypto.randomUUID(), title: '', day: weekday(today),
        start: '08:00', end: '09:00', room: '', teacher: '' })}>+ Clase</Button>}
    </section>
    <section>
      <h3 className="mb-2 font-medium">Enlaces rápidos</h3>
      {links.map(link => <div key={link.id} className="flex items-center gap-2 py-1">
        <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 wrap-anywhere text-[var(--accent)]">
          {link.title} <ArrowUpRight className="inline" size={14} />
          {preview && <span className="block">{link.url}</span>}
        </a>
        {!preview && <IconButton variant="close" aria-label={'Editar ' + link.title} onClick={() => edit(link)}><Pencil size={14} /></IconButton>}
      </div>)}
      {!preview && <Button variant="quiet" onClick={() => edit({ id: crypto.randomUUID(), title: '', url: '' })}>+ Enlace</Button>}
    </section>
    <div className="border-t border-[var(--line)] pt-3 text-xs text-[var(--ink-soft)]">
      <p role="status">{shared ? 'Copia para MCP del ' + new Date(shared.updatedAt).toLocaleString('es') + '. Los cambios nuevos quedan privados.' : 'Sin copia para MCP.'}</p>
      <div className="mt-2 flex flex-wrap justify-end">
        {preview ? <>
          <Button variant="quiet" disabled={busy} onClick={() => show(undefined)}>Volver</Button>
          <Button variant="primary" disabled={busy} onClick={async () => { if (await write(preview, 'share')) show(undefined); }}>Compartir esta copia</Button>
        </> : <>
          {shared && <Button variant="quiet" disabled={busy} onClick={() => write(campus, 'withdraw')}>Retirar al sincronizar</Button>}
          {!!(classes.length || links.length) && <Button variant="quiet" disabled={busy} onClick={() => show(campus)}>Revisar para MCP</Button>}
        </>}
      </div>
    </div>
  </>;
}
