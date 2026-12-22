import type { EntityProfile, EntityTrigger } from './schemas.ts';
export class Speech {
  private line = '';
  private count = 0;
  lineEnd = 0;
  nextLine = 0;
  claim = () => true;
  current(time: number) {
    return time < this.lineEnd ? this.line : '';
  }
  show(text: string, duration: number, time: number) {
    const line = text.trim().split(/\s+/).slice(0, 6).join(' ');
    if (!line || line === this.line || !this.claim()) return;
    this.line = line;
    this.lineEnd = time + duration;
  }
  say(
    trigger: EntityTrigger,
    profile: EntityProfile,
    time: number,
    silent: boolean,
    allowEvent: () => boolean,
  ) {
    const direct = ['touch', 'poke', 'annoyed'].includes(trigger);
    if (!direct && silent) return;
    if (!direct && time < this.nextLine) return;

    const lines =
      profile.dialogues.find((rule) => rule.trigger === trigger)?.lines ??
      (trigger === 'poke' ? ['¡Hola de nuevo!'] : trigger === 'annoyed' ? ['¡Qué cosquillas!'] : []);
    if (lines?.length && (direct || allowEvent())) {
      let next = lines[this.count++ % lines.length];
      if (next === this.line) next = lines.find((s) => s !== this.line) ?? next;
      this.show(next, 3000, time);
      this.nextLine = time + 9000;
    }
  }
}
