import { JournalAiOpinion, JournalEntry } from '../types';
import { GENERIC_LIMITS } from './entries';
import { stripHtml } from '../format';

export function generateAiOpinion(
  entry: JournalEntry,
  emotionLabels: string[],
  includeLimits: boolean,
): JournalAiOpinion {
  const plain = stripHtml(entry.contentHtml);
  const firstSentence = plain.split(/[.!?]/)[0]?.trim() ?? '';
  const ids = entry.emotions;
  const hasAnxiety = ids.includes('ansioso') || entry.templateId === 'ansiedad';
  const hasTired = ids.includes('cansado');
  const hasSad = ids.includes('triste');
  const hasAnger = ids.includes('enojo');
  const hasCalm = ids.includes('tranquilo');

  let summary = '';
  let questions: [string, string];

  if (ids.includes('unsure')) {
    summary =
      'Todavía no hay una palabra clara para esto. Podemos empezar por una escena, sin intentar adivinar la emoción.';
    questions = [
      '¿Qué pasaba justo antes de que te sintieras así?',
      '¿Qué notaste primero en el cuerpo o en tus ganas de hacer algo?',
    ];
  } else if (emotionLabels.length > 1 && !(hasTired && hasCalm && emotionLabels.length === 2)) {
    const labels = new Intl.ListFormat('es').format(emotionLabels.map((label) => '«' + label + '»'));
    summary = 'Marcaste ' + labels + '. Podemos mirar en qué momento apareció cada una.';
    questions = ['¿Cuál notaste primero y qué estaba pasando?', '¿Hubo algún momento en que se mezclaron?'];
  } else if (ids.includes('confusion') || ids.includes('desconexion')) {
    summary = 'Podemos empezar por lo que recuerdas de ese momento, aunque haya partes que no tengas claras.';
    questions = [
      '¿Qué estabas haciendo cuando lo notaste?',
      '¿Hubo algo que te ayudara a volver a prestar atención a lo que pasaba?',
    ];
  } else if (ids.includes('soledad')) {
    summary =
      'Mencionas la soledad. Puede ayudar distinguir si echas de menos a alguien en particular o si hoy te falta compañía.';
    questions = ['¿En qué momento del día lo notaste más?', '¿Qué tipo de compañía te apetecería ahora?'];
  } else if (ids.includes('culpa')) {
    summary =
      'Marcaste culpa. Una forma de mirarla es separar lo que pasó de lo que te estás exigiendo ahora.';
    questions = ['¿Qué parte dependía de ti?', '¿Hay algo concreto que quieras aclarar o reparar?'];
  } else if (ids.includes('alegria') || ids.includes('ilusion')) {
    summary = 'Hay algo de esta experiencia que te apetece recordar. Me quedaría un momento en los detalles.';
    questions = ['¿En qué instante lo notaste?', '¿Qué detalle te gustaría recordar al volver a leer esto?'];
  } else if (hasAnxiety || ids.includes('miedo')) {
    summary = 'Me fijaría en qué estaba pasando cuando apareció esa inquietud.';
    questions = [
      '¿Qué pensamiento apareció primero?',
      '¿Qué te ayudaría a sentirte un poco más cómodo ahora?',
    ];
  } else if (hasAnger || ids.includes('frustracion')) {
    summary =
      'Podríamos separar lo que ocurrió de lo que esperabas que pasara. A veces ahí se entiende mejor el enfado.';
    questions = ['¿Qué fue lo que más te molestó?', '¿Qué te habría gustado decir en ese momento?'];
  } else if (hasSad) {
    summary = 'Al releer esto, me quedaría un momento en la tristeza que marcaste.';
    questions = [
      '¿Cuándo se hizo más presente hoy?',
      '¿Qué te habría gustado que alguien entendiera en ese momento?',
    ];
  } else if (hasTired && hasCalm) {
    summary = 'Marcaste cansancio y calma a la vez. Me da curiosidad en qué momento coincidieron.';
    questions = ['¿Qué estabas haciendo cuando notaste la calma?', '¿Qué preferirías dejar para otro día?'];
  } else if (hasTired || ids.includes('saturado')) {
    summary =
      'Con el cansancio o la sensación de tener demasiadas cosas encima, decidir qué puede esperar puede ser suficiente por hoy.';
    questions = ['¿Qué te consumió más energía?', '¿Hay algo que puedas dejar para mañana?'];
  } else if (hasCalm || ids.includes('alivio')) {
    summary = 'Parece que hubo algo de calma o alivio. Me fijaría en qué cambió alrededor de ese momento.';
    questions = ['¿Qué estaba pasando justo antes?', '¿Qué parte de ese rato te gustaría repetir?'];
  } else {
    summary =
      firstSentence.length > 10
        ? 'Me quedé pensando en «' + firstSentence.slice(0, 110) + '».'
        : emotionLabels.length
          ? 'Elegiste «' + emotionLabels.join(', ') + '». Podemos partir de ahí.'
          : 'Con lo que hay escrito todavía me faltan pistas.';
    questions = ['¿Qué momento del día te viene a la cabeza?', '¿Qué te gustaría contar de ese momento?'];
  }

  if (includeLimits) {
    summary += ` También tengo presentes tus límites de ejemplo: «${GENERIC_LIMITS.join('» y «')}».`;
  }

  return {
    summary,
    questions,
    includedLimits: includeLimits,
    generatedAt: new Date().toISOString(),
  };
}
