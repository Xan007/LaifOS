import type { TodoBucket, TodoItem } from '@laifos/core';
import { step, stage, blank, inks, Plan } from '../model';

export const plans: Plan[] = [
  {
    ...blank(),
    title: 'Ordenar la cama',
    daily: true,
    stages: [
      stage('Despejar la superficie', 'Quitar lo de encima', 'Retirar la sábana'),
      stage('Terminar y acomodar', 'Poner una sábana limpia', 'Estirar el edredón', 'Acomodar las almohadas'),
    ],
  },
  {
    ...blank(),
    title: 'Ordenar la habitación',
    followTheme: false,
    hue: 290,
    stages: [
      stage('Recoger', 'Llevar los vasos a la cocina', 'Echar la ropa al cesto', 'Sacar la basura'),
      stage('Dejar espacio', 'Despejar la mesa', 'Guardar los zapatos', 'Barrer el suelo'),
    ],
  },
];
plans[0].stages[0].steps[0].art = { ink: inks[0] };
plans[0].stages[0].steps[1].art = { gif: '/stickers/warm-mug.jpg' };
plans[1].stages[0].steps[0].art = { ink: inks[2] };
plans[0].stages[1].steps[0].substeps = ['Ajustar esquinas', 'Alisar el centro'].map((label) => ({
  ...step(label),
  done: false,
}));

function sample(text: string, bucket: TodoBucket, note?: string, done = false): TodoItem {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), text, bucket, note, done,
    createdAt: now, updatedAt: now, completedAt: done ? now : null,
  };
}

export const pending = [
  sample('Recoger el paquete', 'today', 'Llevar el comprobante'),
  sample('Regar las plantas', 'today'),
  sample('Preparar la salida del sábado', 'week', 'Mirar los horarios del tren'),
  sample('Comprar jabón', 'week'),
  sample('Ordenar las fotos del viaje', 'someday'),
  sample('Devolver el libro', 'today', undefined, true),
];
