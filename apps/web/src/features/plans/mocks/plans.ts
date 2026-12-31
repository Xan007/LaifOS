import { civil,shift } from '../../schedule/calendar';
import type { TodoBucket, TodoItem } from '@laifos/core';
import { step, stage, blank, inks, Plan } from '../model';

export const plans: Plan[] = [
  {
    ...blank(),
    title: 'Ordenar la cama',
    daily: true,
    finish: 'holo',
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
    finish: 'cosmos',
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

function sample(text: string, bucket: TodoBucket, note?: string, done = false, course?: string): TodoItem {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), text, bucket, note, done, course,
    createdAt: now, updatedAt: now, completedAt: done ? now : null,
  };
}

if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('album')) {
  plans[1].keepsake={idea:'Dejar sitio para dibujar',note:'Me quedé junto al escritorio'};
  for (const [i,title] of ['Mi primer fanzine','El rincón de lectura','Una tarde en bici','Plantas en la ventana'].entries()) {
    const items = [
      ['Elegir las fotos','Maquetar','Imprimir la portada'],
      ['Mover la mesa','Colocar la lámpara','Ordenar los libros'],
      ['Mirar el camino','Preparar agua','Llegar al mirador'],
      ['Elegir las macetas','Mezclar la tierra','Trasplantar'],
    ][i];
    const page=stage('Pasos',...items);
    page.steps.forEach((step,n)=>{step.art={ink:inks[(n+i)%6]}});
    const day=shift(civil(),-(1+i*5));
    plans.push({...blank(),title,stages:[page],hue:[66,155,255,20][i],followTheme:false,keepsake:{finished:day}});
  }
}

export const pending = [
  sample('Recoger el paquete', 'today', 'Llevar el comprobante'),
  sample('Regar las plantas', 'today'),
  sample('Taller de derivadas parciales', 'today', 'Ejercicios 1 al 6', false, 'Cálculo'),
  sample('Informe de laboratorio', 'week', 'Revisar gráficas de velocidad', false, 'Física'),
  sample('Preparar la salida del sábado', 'week', 'Mirar los horarios del tren'),
  sample('Comprar jabón', 'week'),
  sample('Ordenar las fotos del viaje', 'someday'),
  sample('Devolver el libro', 'today', undefined, true),
];

if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('album')) {
  pending.push(...['Cambiar las sábanas','Recoger el pedido','Arreglar la luz','Limpiar el teclado',
    'Preparar la mochila','Regar la albahaca','Guardar los bocetos','Ordenar los cables',
    'Enviar el archivo','Imprimir una foto','Lavar la bici','Hacer la compra','Doblar la ropa',
    'Cambiar la pila','Pedir cita','Guardar el taladro','Limpiar la mesa','Lavar las tazas']
    .map(text=>sample(text,'today',undefined,true)));
}
