import type { AppEvent } from './event-bus.ts';
export function reactsTo(event: AppEvent) {
  return [
    'habit:positive',
    'habit:negative',
    'emotion:checkin',
    'plan:completed',
    'plan:step_done',
    'journal:saved',
    'app:unlocked',
  ].includes(event.type);
}
export class TouchHistory {
  private count = 0;
  private last = -1000;
  repeated(time: number) {
    this.count = time - this.last < 500 ? this.count + 1 : 1;
    this.last = time;
    return this.count >= 4;
  }
}
