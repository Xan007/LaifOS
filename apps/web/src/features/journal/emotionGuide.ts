import { stripHtml, type JournalEntry } from './journal';

export const cues = [
  { label: 'Tengo un nudo en el pecho', ids: ['ansioso', 'miedo', 'triste'] },
  { label: 'Todo me irrita', ids: ['enojo', 'frustracion', 'saturado'] },
  { label: 'No tengo energía', ids: ['cansado', 'saturado', 'triste'] },
  { label: 'Extraño a alguien', ids: ['soledad', 'triste', 'ilusion'] },
  { label: 'Estoy como en automático', ids: ['desconexion', 'neutral', 'confusion'] },
  { label: 'Le doy vueltas a algo', ids: ['ansioso', 'culpa', 'confusion'] },
  { label: 'Me siento más ligero', ids: ['alivio', 'tranquilo', 'alegria'] },
  { label: 'Tengo ganas de hacer cosas', ids: ['ilusion', 'alegria', 'tranquilo'] },
];

const signals: [RegExp, string[]][] = [
  [/\b(?:rabia|enojo|furia|enojad[oa]|me irrita|me molesta|me dio bronca)\b/i, ['enojo', 'frustracion']],
  [/\b(?:agotad[oa]|cansad[oa]|sin energ[ií]a|cuerpo pesado|no doy m[aá]s)\b/i, ['cansado', 'saturado']],
  [
    /\b(?:presi[oó]n en el pecho|ansiedad|ansios[oa]|nervios|dando vueltas|no paro de pensar)\b/i,
    ['ansioso', 'miedo'],
  ],
  [/\b(?:me siento sol[oa]|soledad|extraño a|echo de menos)\b/i, ['soledad', 'triste']],
  [/\b(?:triste|llorar|lloré|tristeza|me duele)\b/i, ['triste', 'soledad']],
  [/\b(?:me asusta|tengo miedo|asustad[oa])\b/i, ['miedo', 'ansioso']],
  [/\b(?:alegr[ií]a|feliz|content[oa]|me ilusiona)\b/i, ['alegria', 'ilusion']],
  [/\b(?:alivio|en paz|en calma|tranquil[oa]|más quieta)\b/i, ['tranquilo', 'alivio']],
  [/\b(?:culpa|me arrepiento)\b/i, ['culpa', 'triste']],
  [/\b(?:bloquead[oa]|saturad[oa]|abrumad[oa])\b/i, ['saturado', 'frustracion']],
  [/\b(?:no siento nada|en autom[aá]tico|desconectad[oa])\b/i, ['desconexion', 'confusion']],
];

export function suggestEmotionsFromEntry(entry: JournalEntry) {
  const text = entry.title + ' ' + stripHtml(entry.contentHtml.replace(/<h[1-3][^>]*>.*?<\/h[1-3]>/gi, ' '));
  const hits = signals
    .flatMap(([pattern, ids]) => {
      const match = pattern.exec(text);
      if (!match || /\b(?:no|nunca|sin|tampoco) (?:\w+ ){0,3}$/i.test(text.slice(0, match.index))) return [];
      return [{ phrase: match[0], ids }];
    })
    .slice(0, 3);
  return {
    phrases: hits.map((h) => h.phrase),
    ids: [...new Set([...hits.map((h) => h.ids[0]), ...hits.flatMap((h) => h.ids)])].slice(0, 3),
  };
}
