export type View = 'hoy' | 'diario' | 'habitos' | 'planes' | 'chat' | 'ajustes';
type Flags = {
 'entity:command':{id:string;action:string;text:string};
  'emotion:checkin': { valence: 'draining' | 'grounding' | 'neutral'; emotion: string };
  'journal:typing': { active: boolean };
  'ui:despejar': { active: boolean };
  'app:view_changed': View;
};
type Signals =
  | 'app:unlocked'
  | 'habit:positive'
  | 'habit:negative'
  | 'plan:step_done'
  | 'plan:completed'
  | 'focus:started'
  | 'focus:ended'
  | 'journal:saved';
export type AppEvent =
  { [K in keyof Flags]: { type: K; payload: Flags[K] } }[keyof Flags] | { type: Signals };
type Listener = (event: AppEvent) => void;
export function createLaifosEventBus() {
  const listeners = new Set<Listener>();
  return {
    subscribe(fn: Listener) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    emit(...args: [Signals] | { [K in keyof Flags]: [K, Flags[K]] }[keyof Flags]) {
      const event = { type: args[0], payload: args[1] } as AppEvent;
      for (const fn of listeners) {
        try {
          fn(event);
        } catch {
          /* Optional consumers must never interrupt a domain action. */
        }
      }
    },
  };
}
