import { useState } from 'react';
import { Button } from '../../components/ui/Controls';
import type { TodoItem } from '@laifos/core';

export function QuickTodo({ write }: { write: (item: TodoItem) => Promise<boolean> }) {
  const [text, setText] = useState<string>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!text?.trim() || busy) return;
    const now = new Date().toISOString();
    setBusy(true);
    try {
      const ok = await write({ id: crypto.randomUUID(), text: text.trim(), bucket: 'today',
        createdAt: now, updatedAt: now, done: false });
      if (ok) setText(undefined);
      setMessage(ok ? 'Guardado para hoy' : 'No se pudo guardar. Inténtalo otra vez.');
    } catch {
      setMessage('No se pudo guardar. Inténtalo otra vez.');
    } finally { setBusy(false); }
  }

  return (
    <div className="mb-3 text-sm text-[var(--ink-soft)]">
      {text === undefined ? (
        <Button variant="quiet" onClick={() => { setText(''); setMessage(''); }}>+ Apuntar pendiente</Button>
      ) : (
        <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); void submit(); }}>
          <input autoFocus aria-label="Pendiente de hoy" placeholder="¿Qué queda para hoy?" maxLength={200}
            className="min-w-0 flex-1 rounded-lg bg-[var(--bg-inset)] px-3 py-2"
            value={text} disabled={busy} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape' && !busy) setText(undefined); }} />
          <Button type="submit" variant="primary" disabled={busy || !text.trim()}>Guardar</Button>
          <Button type="button" variant="quiet" disabled={busy} onClick={() => setText(undefined)}>Cancelar</Button>
        </form>
      )}
      <span className="block px-3" role="status">{message}</span>
    </div>
  );
}
