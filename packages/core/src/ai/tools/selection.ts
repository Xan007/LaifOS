import { z } from 'zod';
import { tool } from './base.ts';
import type { AiToolDefinition } from './types.ts';
import type { AiChatMessage } from '../types.ts';

// Load more tools on demand so small context windows do not need every schema.
const domains = {
  shopping:['shopping'],plan: ['plan'],
  todo: ['todo', 'todo_item'],
  journal: ['journal', 'journal_template', 'emotion_item'],
  habit: ['habit'],
  training: ['training'],
  entity: ['entity'],
  base: ['phrase', 'boundary'],
  system: ['system'],
  today: ['today'],
  ui: ['ui'],
};
const domain = z.enum(['shopping','plan', 'todo', 'journal', 'habit', 'training', 'entity', 'base', 'system', 'today', 'ui']);
export const loadTools = tool(
  'ui',
  'load_tools',
  'Habilitar herramientas de otra sección para la siguiente llamada. Úsala si falta una acción.',
  'read',
  z.object({ domain }),
  async ({ domain }) => ({ domain }),
);
const matches: Record<keyof typeof domains, RegExp> = {
 shopping:/compr|mercado|precio|receta|sodio|exito|grupo|presupuesto|carrito|descuento/,
  plan: /\b(plan(es)?|pasos?|enfoc|focus|post-?it|pincel|canvas|cuadrito|steps?)/,
  todo: /\b(pendiente|tarea|to-?do|lista|recordar|prioridad)/,
  journal: /\b(diario|entrada|escrib|reflexi|emoci|siento|plantilla|template|journal|entry|mood)/,
  habit: /\b(habito|rutina|tropiezo|habit)/,
  training: /entren|calisteni|ejercici|rutina|serie|reps|repeticion|flexion|dominad|remo|plancha|movilidad|calentamiento|muscul|workout|descanso/,
  entity:
    /\b(entidad|personita|mascota|sprite|fotograma|frame|anima|papoi|salta|habla|gato|gatito|perro|entit)/,
  base: /\b(frase|limite|mi base|phrase|boundary|boundaries)/,
  system:
    /\b(ajuste|config|llave|clave|modelo|proveedor|backup|respaldo|sincroniz|sync|gif|sticker|klipy|unsplash|portada|media|foto|imagen|settings|tono|autonomia)/,
  today: /\b(resumen|today|overview|mi dia|que tengo|como va)/,
  ui: /\b(abr|ir a|llevame|naveg|vista|tema|color|paleta|despej|bloque|modo|oscuro|claro)/,
};
export function selectToolsForTurn(all: AiToolDefinition[], messages: readonly AiChatMessage[]) {
  const latest = messages.findLast((m) => m.role === 'user');
  const text = (latest?.role === 'user' ? latest.content : '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
  const selected = new Set<string>();
  const expanded = new Set<string>();
  for (const key of domain.options)
    if (matches[key].test(text)) for (const cat of domains[key]) selected.add(cat);
  const draw = /dibuj|pint|garabato|trazo|sketch|draw|ilustra|lienzo/.test(text);
  if (draw && !selected.has('plan')) selected.add('entity');
  if (!selected.size && /hoy/.test(text)) selected.add('today');
  if (selected.has('today') && !/resumen|que tengo|como va/.test(text) && selected.size > 1)
    selected.delete('today');
  for (const m of messages) {
    if (m.role !== 'tool' || m.isError) continue;
    if (m.name === loadTools.name) {
      const parsed = loadTools.inputSchema.safeParse(m.result);
      if (parsed.success) for (const cat of domains[domain.parse(parsed.data.domain)]) expanded.add(cat);
    }
  }
  const animation = /animaci|animar|fotograma|frame|sprite|idle|walk|fps|capa|expresion/.test(text);
  const newEntity =
    /\b(crea|genera|hazme|dibuja)\w*\s+(una?|otra?|nueva?|nuev[oa]s)\b/.test(text) && selected.has('entity');
  const created = messages.some((m) => m.role === 'tool' && !m.isError && m.name === 'create_entity');
  const creation = /\b(crea|agrega|anade|haz|prepara|genera)/.test(text);
  return [
    ...all.filter((t) => {
      if (t.name === 'get_app_state' || expanded.has(t.category)) return true;
      if (!selected.has(t.category)) return false;
      if (t.category === 'entity') {
        if (t.name === 'manage_entity_animation' && !animation) return false;
        if (t.name === 'draw_entity_frame' && ((!draw && !animation) || (newEntity && !animation)))
          return false;
        if (
          t.name === 'create_entity' &&
          ((!newEntity && !draw && !creation) || (created && !/varias|dos|tres|entidades/.test(text)))
        )
          return false;
        if (t.name === 'manage_entity_dialogues' && !/frase|dialog|mensaje|texto|linea/.test(text))
          return false;
        if (
          newEntity &&
          ['delete_entity', 'get_entity', 'list_entities', 'update_entity_profile'].includes(t.name) &&
          !/(elimina|borr|actualiza|consulta|edita|lista|cambia)/.test(text)
        )
          return false;
      }
      if (t.name === 'draw_plan_step_canvas' && !draw) return false;
      if (t.name === 'set_plan_step_media' && !selected.has('system')) return false;
      if (
        creation &&
        ['plan', 'todo_item', 'todo'].includes(t.category) &&
        !/(elimin|borr|quita|reinic|convier|marca|complet|actualiza|modifica|edita|cambia|mueve)/.test(text)
      )
        return /^(create_|manage_|draw_|set_|open_)/.test(t.name);
      return true;
    }),
    loadTools,
  ];
}
