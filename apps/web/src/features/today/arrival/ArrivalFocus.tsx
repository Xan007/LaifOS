import { createContext, useContext, useEffect } from 'react';
import { Button } from '../../../components/ui/Controls';
import type { ArrivalDoor } from './types';

export const ArrivalFocus = createContext<ArrivalDoor | undefined>(undefined);
export const useArrivalFocus = () => useContext(ArrivalFocus);

export function useFocusedAction(action: ArrivalDoor | undefined, today: boolean, journal: boolean, finish: () => void) {
  const active = action?.id === 'write-today' ? journal : today;
  useEffect(() => {
    if (action && !active) finish();
  }, [action, active, finish]);
  return active ? action : undefined;
}

export function ExitArrivalFocus({ finish }: { finish: () => void }) {
  return (
    <div className="mx-auto mb-6 flex w-full max-w-2xl justify-end">
      <Button variant="quiet" onClick={finish}>Vista completa</Button>
    </div>
  );
}
