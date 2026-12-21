import type { Habit, Mark } from './types';

export function leafFor(marks: Mark[] = []): 'full' | 'minimal' | undefined {
  return marks.includes('pos') ? 'full' : marks.includes('minimal') ? 'minimal' : undefined;
}

export function leaves(habit: Habit) {
  return Object.entries(habit.log).flatMap(([date, marks]) => {
    const type = leafFor(marks);
    return type ? [{ date, type }] : [];
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export function color(habit: Habit, type: 'full' | 'minimal') {
  return type === 'full' ? `oklch(67% .132 ${habit.fullLeafHue ?? 148})`
    : `oklch(80% .097 ${habit.minimalLeafHue ?? 86})`;
}
