import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Controls';

type Request = { message: string; action: string; resolve: (accepted: boolean) => void };
let present: ((request: Request) => void) | undefined;

// Fail closed outside the unlocked shell. Never carry a request across a lock.
export function confirmAction(message: string, action = 'Continuar') {
  return new Promise<boolean>(resolve => {
    if (!present) resolve(false);
    else present({ message, action, resolve });
  });
}

export function ConfirmationHost() {
  const [request, show] = useState<Request | null>(null);
  useEffect(() => {
    let current: Request | null = null;
    present = next => {
      if (current) return next.resolve(false);
      current = next;
      show({ ...next, resolve: accepted => {
        if (current !== next) return;
        current = null;
        show(null);
        next.resolve(accepted);
      } });
    };
    return () => {
      present = undefined;
      current?.resolve(false);
    };
  }, []);

  if (!request) return null;
  return (
    <Modal open elevated compact label="Confirmar acción" onClose={() => request.resolve(false)}>
      <p className="whitespace-pre-wrap text-base text-[var(--ink)]">{request.message}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="quiet" className="min-h-12" onClick={() => request.resolve(false)}>Cancelar</Button>
        <Button variant="primary" className="min-h-12" onClick={() => request.resolve(true)}>{request.action}</Button>
      </div>
    </Modal>
  );
}
