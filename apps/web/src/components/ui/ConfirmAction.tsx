import { useEffect, useState } from 'react';
import { Button } from './Controls';
import { MotionSheet } from './MotionSheet';

type Request = { message: string; action: string; resolve: (ok: boolean) => void };
let present: ((request: Request) => void) | undefined;

export function confirmAction(message: string, action: string) {
  return new Promise<boolean>(resolve => {
    if (!present) resolve(false);
    else present({message,action,resolve});
  });
}

export function ConfirmationHost() {
  const [request,set] = useState<Request>();
  useEffect(() => {
    let current: Request | undefined;
    present = next => {
      current?.resolve(false);
      current = next;
      set(next);
    };
    return () => {
      present = undefined;
      current?.resolve(false);
    };
  },[]);
  const finish = (ok:boolean) => { request?.resolve(ok); set(undefined); };
  return <MotionSheet open={!!request} label="Confirmar acción" size="sm" onClose={()=>finish(false)}>
    <div className="space-y-5 p-5">
      <p className="break-words text-sm">{request?.message}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={()=>finish(false)}>Cancelar</Button>
        <Button variant="primary" onClick={()=>finish(true)}>{request?.action}</Button>
      </div>
    </div>
  </MotionSheet>;
}
