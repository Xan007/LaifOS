import type { RepeatRule, Timing } from '@laifos/core';

export function civil(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

export function local(day: string) {
  return new Date(day + 'T12:00:00');
}

export function shift(day: string, amount: number, unit: 'day' | 'week' | 'month' = 'day') {
  const date = local(day);
  if (unit === 'month') {
    const original = date.getDate();
    date.setMonth(date.getMonth() + amount, 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(original, end));
  } else {
    date.setDate(date.getDate() + amount * (unit === 'week' ? 7 : 1));
  }
  return civil(date);
}

export const weekday = (day: string) => (local(day).getDay() + 6) % 7;
export const monday = (day: string) => shift(day, -weekday(day));
export const first = (day: string) => day.slice(0, 8) + '01';
export const monthEnd = (day: string) => shift(shift(first(day), 1, 'month'), -1);
export const sunday = (day: string) => shift(monday(day), 6);
export const daily = (anchor = civil()): RepeatRule => ({ kind: 'interval', every: 1, unit: 'day', anchor });
export const days = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

function nextWeekday(from: string, selected: number[]) {
  const index = weekday(from);
  return shift(from, Math.min(...selected.map(day => (day - index + 7) % 7)));
}

// Use local calendar boundaries, never a fixed number of milliseconds per day.
export function occurrence(timing: Timing = {}, log: string[] = [], today = civil()) {
  const { repeat, until, start, resumeOn, paused } = timing;
  const last = log.at(-1);
  const lower = [start, resumeOn, today].reduce<string>((a, b) => b && b > a ? b : a, today);
  let next = start ?? until;
  let count = 0;
  let met = false;
  let skipTo = shift(today, 1);
  if (repeat?.kind === 'quota') {
    const monthly = repeat.period === 'month';
    const from = monthly ? first(today) : monday(today);
    const end = monthly ? monthEnd(today) : sunday(today);
    count = log.filter(day => day >= from && day <= end && (!start || day >= start)).length;
    met = count >= repeat.times;
    skipTo = shift(end, 1);
    next = met && lower < skipTo ? skipTo : lower;
  } else if (repeat?.kind === 'interval') {
    const due = last ? shift(last, repeat.every, repeat.unit) : start ?? repeat.anchor;
    met = !!last && due > today;
    next = due > lower ? due : lower;
    skipTo = shift(next, repeat.every, repeat.unit);
  } else if (repeat?.kind === 'weekdays') {
    met = last === today;
    next = nextWeekday(met && lower === today ? shift(today, 1) : lower, repeat.days);
    skipTo = nextWeekday(shift(next, 1), repeat.days);
  }
  const ended = !!repeat && !!until && !!next && next > until;
  const startsLater = (!!start && start > today) || (!!resumeOn && resumeOn > today);
  const waiting = repeat
    ? !!paused || ended || (!!next && next > today)
    : !!paused || startsLater;
  const available = !waiting && (!repeat || !met);
  return { next, count, met, ended, available, skipTo };
}

export function shortDate(day: string, today = civil()) {
  return local(day).toLocaleDateString('es', {
    day: 'numeric', month: 'short', year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  });
}

export function rhythm(rule: RepeatRule) {
  if (rule.kind === 'quota') {
    const unit = rule.period === 'week' ? 'por semana' : 'al mes';
    return (rule.times === 1 ? 'Una vez' : rule.times + ' veces') + ' ' + unit;
  }
  if (rule.kind === 'weekdays') return [...rule.days].sort().map(d => days[d]).join(', ');
  const [one, many] = { day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'] }[rule.unit];
  return rule.every === 1 ? 'Cada ' + one : 'Cada ' + rule.every + ' ' + many;
}

export function describe(timing?: Timing, log?: string[], today = civil()): string {
  if (!timing) return '';
  const { start, until, repeat, paused } = timing;
  const tomorrow = shift(today, 1);
  const date = (day: string) => shortDate(day, today);
  const relative = (day: string) => day === today ? 'hoy' : day === tomorrow ? 'mañana' : date(day);
  if (repeat) {
    const status = occurrence(timing, log, today);
    const label = repeat.kind === 'quota' && log
      ? status.count + ' de ' + repeat.times + (repeat.period === 'week' ? ' esta semana' : ' este mes')
      : rhythm(repeat);
    if (paused) return label + ' / En pausa';
    if (status.ended) return label + ' / Fin de la serie';
    if (status.next && status.next > today) {
      return label + (start && start === status.next ? ' / Desde el ' + date(status.next) : ' / Próxima ' + relative(status.next));
    }
    if (until) return label + ' / Hasta el ' + date(until);
    return label;
  }
  const suffix = paused ? ' / En pausa' : '';
  if (start && until && start !== until) {
    return (until < today ? 'Venció el ' + date(until) : 'Del ' + date(start) + ' al ' + date(until)) + suffix;
  }
  if (start) return (start === today ? 'Hoy' : start === tomorrow ? 'Mañana' : date(start)) + suffix;
  if (until) return (until < today ? 'Venció el ' : 'Hasta el ') + date(until) + suffix;
  return paused ? 'En pausa' : '';
}
