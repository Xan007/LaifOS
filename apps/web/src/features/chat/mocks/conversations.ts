import { type JournalChatContext } from '../../journal/types';
import { Thread, Turn } from '../types';

let sequence = 0;
export const uid = () => String(++sequence);
export const createThread = (context?: JournalChatContext): Thread => ({
  id: uid(),
  title: context?.title ?? '',
  draft: '',
  turns: [],
  context,
  style: 'Conversar',
});
export const example: Thread = {
  ...createThread(),
  title: 'Ordenar el cuarto',
  turns: [
    {
      id: uid(),
      prompt: 'Hoy no he podido avanzar con el cuarto.',
      reply: '¿Empezamos solo por sacar los vasos del escritorio? El resto puede esperar.',
      references: [
        'Plan de ejemplo: Ordenar la habitación',
        'Límite de ejemplo: No exigirme todo en un solo día',
      ],
      version: 0,
      style: 'Conversar',
    },
  ],
};

export function simulate(turn: Turn, previous?: Turn) {
  const text = turn.prompt.toLowerCase();
  const alt = turn.version % 2 === 1;
  const fragment = turn.prompt.length > 85 ? turn.prompt.slice(0, 82) + '…' : turn.prompt;
  if (turn.style === 'Solo escuchar' || /desahog|solo escucha/.test(text))
    return alt
      ? 'Puedes seguir por donde te salga, aunque cambies de tema.'
      : 'Te leo. Me quedo con «' + fragment + '». Puedes contarlo sin buscar una solución ahora.';
  if (turn.style === 'Pensar opciones' || /paso|opciones|organiza|ordenar|tarea/.test(text))
    return alt
      ? '¿Qué parte podrías dejar para mañana? Podemos empezar por quitar algo de la lista.'
      : 'Veo dos maneras de empezar.\n\n1. Elegir algo que puedas terminar en unos minutos.\n2. Apartar lo que puede esperar y decidir después.\n\n¿Cuál te cuesta menos ahora?';
  if (turn.references.length && /diario|entrada|lo que escrib|qué ves|que ves/.test(text)) {
    const quote = turn.references[0].split('\n').slice(2).join(' ').slice(0, 110);
    return alt || !quote
      ? '¿Qué añadirías hoy a esa entrada si volvieras a escribirla?'
      : 'Me detuve en «' + quote + '». ¿Qué estaba pasando justo antes de ese momento?';
  }
  if (/enoja|rabia|molest|enfad|discusi/.test(text))
    return alt
      ? '¿Qué te hubiese gustado poder decir en ese momento?'
      : '¿Qué fue lo que más te molestó, lo que pasó o cómo te hablaron?';
  if (/triste|soledad|solo|extraño|llora/.test(text))
    return alt
      ? '¿Hay alguien con quien te gustaría compartir esto, aunque fuera en un mensaje corto?'
      : '¿Qué momento de hoy se te hizo más pesado? Si prefieres, podemos quedarnos en lo que acabas de contar.';
  if (/ansied|nervi|preocup|vueltas|miedo/.test(text))
    return alt
      ? '¿Qué parte sigue sin respuesta y cuál tienes clara?'
      : '¿Qué idea vuelve una y otra vez? Podemos escribirla tal como aparece.';
  if (/no sé|no se |siento|emocion/.test(text))
    return alt
      ? 'Si no tuvieras que ponerle nombre, ¿cómo describirías este rato?'
      : '¿Se parece más a estar sin energía, a tener la cabeza llena o a algo distinto?';
  if (/^(hola|buenas)/.test(text))
    return alt ? 'Hola. ¿Cómo va el día?' : 'Hola, te leo. ¿Qué tienes en mente?';
  if (turn.references.length)
    return alt
      ? '¿Hay alguna parte de la entrada que hoy leerías de otra manera?'
      : 'Al releer «' + turn.references[0].split('\n')[0] + '», ¿qué parte te gustaría entender mejor?';
  if (previous && !alt)
    return (
      'Antes mencionaste «' +
      previous.prompt.slice(0, 65) +
      '». ¿Cómo se conecta con lo que acabas de contar?'
    );
  return alt
    ? '¿Qué te gustaría que cambiara de esto?'
    : 'Sobre «' + fragment + '», ¿quieres contarme qué pasó antes o pensar qué hacer ahora?';
}

export const prompts = ['Quiero desahogarme', 'No sé qué siento', 'Ayúdame a ordenar mis ideas'];
