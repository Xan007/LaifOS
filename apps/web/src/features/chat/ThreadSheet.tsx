import { useId } from 'react';
import type { ChatThread } from '@laifos/core';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Controls';
import type { useVaultChat } from '../vault/hooks/useVaultChat';

export type ThreadAction = { item: ChatThread; remove: boolean };

export function ThreadSheet({action:{item,remove},chat,close}: {
  action: ThreadAction; chat: ReturnType<typeof useVaultChat>; close: () => void;
}) {
  const formId = useId();
  const title = remove ? '¿Eliminar conversación?' : 'Renombrar conversación';
  return <Sheet open label={title} size="sm" onClose={close} elevated
    footer={(
      <div className="app-sheet-actions">
        <Button type="button" variant="quiet" onClick={close}>Cancelar</Button>
        <Button type="submit" form={formId} variant={remove ? 'danger' : 'primary'} disabled={chat.generating}>{remove ? 'Eliminar' : 'Guardar'}</Button>
      </div>
    )}
  >
    <form id={formId} className="space-y-4" onSubmit={e => {
      e.preventDefault();
      const name = String(new FormData(e.currentTarget).get('title') ?? '').trim();
      if (!remove && !name || chat.generating) return;
      if (remove) void chat.deleteThread(item.id);
      else void chat.renameThread(item.id,name);
      close();
    }}>

      {remove ? <p>Se eliminarán «{item.title}» y sus mensajes.</p> :
        <input name="title" required autoFocus aria-label="Nombre" maxLength={160} defaultValue={item.title}
          className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-base"/>}
    </form>
  </Sheet>;
}
