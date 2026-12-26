import type { EntityProfile, EntityTrigger } from './schemas.ts';
// Repair only complete UTF-8 sequences previously decoded as Latin-1 / Windows-1252.
// Never rewrite stored dialogue or decode already valid Unicode around a damaged word.
const windowsSymbols = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const utf8 = new TextDecoder('utf-8', { fatal: true });
export function displayLine(text: string) {
  return text.replace(/(?:[ÂÃ][\s\S]|â[\s\S]{2}|ð[\s\S]{3})/gu, (part) => {
    const bytes = Array.from(part, (char) => {
      const n = char.codePointAt(0)!;
      return n <= 255 ? n : windowsSymbols.indexOf(char) + 128;
    });
    if (bytes.slice(1).some((b) => b < 128 || b > 191)) return part;
    try {
      return utf8.decode(new Uint8Array(bytes));
    } catch {
      return part;
    }
  }).normalize('NFC').trim().replace(/\s+/gu, ' ');
}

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
    const line = displayLine(text);
    if (!line || (line === this.line && time < this.lineEnd) || !this.claim()) return false;
    this.line = line;
    this.lineEnd = time + duration;
    return true;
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
