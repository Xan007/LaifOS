import type { ClassSlot } from '@laifos/core';

const rows = [
  [0, '08:00', '09:30', 'Cálculo', 'Aula 201'],
  [0, '11:00', '12:30', 'Diseño', 'Taller 3'],
  [1, '09:00', '11:00', 'Física', 'Lab 2'],
  [1, '13:00', '14:30', 'Inglés', 'Aula 106'],
  [2, '08:00', '09:30', 'Cálculo', 'Aula 201'],
  [2, '10:00', '12:00', 'Programación', 'Sala 5'],
  [3, '09:00', '11:00', 'Física', 'Lab 2'],
  [3, '12:00', '13:30', 'Inglés', 'Aula 106'],
  [4, '10:00', '12:00', 'Diseño', 'Taller 3'],
] as const;

export const exampleClasses: ClassSlot[] = rows.map(([day, start, end, title, room], index) =>
  ({ id: 'example-' + index, day, start, end, title, room, teacher: '' }));
