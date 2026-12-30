import { morningPrompt } from '../morning/morningLine.ts';

export const defaultRhythm = {
  enabled: false, morning: false, closing: true, returns: false, workout: false, deadlines: false,
  discrete: true, start: '08:30', end: '20:00', quietStart: '22:30', quietEnd: '07:30',
};
export type Rhythm = typeof defaultRhythm;
export type ReminderKind = 'morning' | 'closing' | 'return' | 'deadline';
export interface Reminder { at: Date; kind: ReminderKind; body: string }
export interface Activity {
  rest: boolean; completed: boolean; pending: boolean; workout: boolean; journal: boolean;
  deadlines: string[];
  morningDone?: boolean;
  morningSince?: string;
}

export function silent(time: string, p: Rhythm) {
  return p.quietStart < p.quietEnd ? time >= p.quietStart && time < p.quietEnd
    : time >= p.quietStart || time < p.quietEnd;
}

const lines = {
  closing: ['¿Dos minutos para cerrar el día?', '¿Queda algo de dos minutos?', '¿Una última hoja en dos minutos?'],
  return: ['Tu árbol sigue aquí, sin prisa. ¿Dos minutos?', '¿Volvemos con una hoja pequeña?'],
  deadline: ['Hay un pendiente con fecha para hoy.'],
  quiet: ['¿Un momento para ti?', 'Cuando te venga bien.', '¿Tienes dos minutos?'],
};

export function planRetention(now: Date, p: Rhythm, state: Activity, sent: number[] = []) {
  const result: Reminder[] = [];
  if (!p.enabled) return result;
  // One-shot horizon renewed on foreground. No repeating alarm can outlive a change of plan.
  for (let day=0; day<21; day++) {
    const date = new Date(now);
    date.setDate(now.getDate()+day);
    const key = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
    const add = (kind: ReminderKind, time: string) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || silent(time,p)) return;
      const at = new Date(key+'T'+time+':00');
      if (!(at > now) || silent(at.toTimeString().slice(0,5),p)) return;
      if (!day && kind !== 'deadline' && sent.filter(slot=>slot!==2).length >= 2) return;
      if (day === 0 && sent.includes(kind === 'morning' ? 0 : kind === 'closing' ? 1 : 2)) return;
      if (result.some(item => +item.at === +at)) return;
      if (kind === 'morning') {
        // Fade support by calendar days, even when the app stays closed.
        const age = Math.floor((Date.parse(key) - Date.parse(state.morningSince ?? key)) / 86400000);
        if (age >= 21 || (age >= 14 ? age !== 14 && age !== 18 : age >= 7 && age % 2 !== 0)) return;
        const prompt = morningPrompt(key);
        result.push({ at, kind, body: p.discrete ? prompt.short : prompt.text });
        return;
      }
      const pool = p.discrete ? lines.quiet : lines[kind];
      const n = Math.floor(Date.parse(key)/86400000) + (kind === 'return' && p.discrete && (day === 6 || day === 20) ? 1 : 0);
      result.push({at, kind, body:pool[(n + (kind==='closing'?1:0))%pool.length]});
    };
    if (p.deadlines && state.deadlines.includes(key)) add('deadline','12:00');
    if (!day && (state.rest || state.completed || state.workout || state.journal)) continue;
    // After two unanswered returns leave at least ten full days silent.
    if (day >= 3) {
      if (p.returns && (day === 3 || day === 6 || day === 17 || day === 20)) add('return',p.end);
      continue;
    }
    if (p.morning && !(day === 0 && state.morningDone)) add('morning',p.start);
    if (!day && p.closing && state.pending) add('closing',p.end);
  }
  return result.sort((a,b)=>+a.at-+b.at);
}

export function restAlert(end: number|null, now: number, hidden: boolean, prefs: Rhythm) {
  return prefs.enabled && prefs.workout && hidden && end && end > now ? end : null;
}
