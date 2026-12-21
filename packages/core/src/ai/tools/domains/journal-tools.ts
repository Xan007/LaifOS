import { findEmotionGuide } from '../../../journal/emotion-guide.ts';
import { journalDate } from '../../../journal/journal-date.ts';

import { z } from 'zod';
import { marked, type Token } from 'marked';
import {
  journalEntrySchema,
  journalTemplateSchema,
  emotionCatalogItemSchema,
  type JournalContent,
} from '../../../schemas/index.ts';
import { buildEmotionAnalytics } from '../../../journal/emotion-analytics.ts';
import { byId, crud, flag, id, media, now, store, tool, uuid } from '../base.ts';
function inline(tokens: Token[], marks: { type: string }[] = []): object[] {
  return tokens.flatMap((t): object[] => {
    if (t.type === 'br') return [{ type: 'hardBreak' }];
    const mark =
      t.type === 'strong'
        ? 'bold'
        : t.type === 'em'
          ? 'italic'
          : t.type === 'del'
            ? 'strike'
            : t.type === 'codespan'
              ? 'code'
              : null;
    const next = mark ? [...marks, { type: mark }] : marks;
    if ('tokens' in t && t.tokens) return inline(t.tokens, next);
    const text = 'text' in t ? t.text : t.raw;
    return text ? [{ type: 'text', text, marks: next }] : [];
  });
}
export function journalContent(source: string, previous?: JournalContent): JournalContent {
  const content: object[] = Array.isArray(previous?.doc.content) ? [...previous.doc.content] : [];
  if (previous?.plainText && !content.length)
    content.push({ type: 'paragraph', content: [{ type: 'text', text: previous.plainText }] });
  const lines: string[] = [];
  for (const t of marked.lexer(source)) {
    if (t.type === 'space') continue;
    if (t.type === 'list') {
      content.push({
        type: t.ordered ? 'orderedList' : 'bulletList',
        content: t.items.map((item: { text: string }) => {
          lines.push(item.text);
          return {
            type: 'listItem',
            content: [{ type: 'paragraph', content: inline(marked.Lexer.lexInline(item.text)) }],
          };
        }),
      });
    } else {
      const text = 'text' in t ? t.text : t.raw;
      lines.push(text.replace(/\*\*|~~|\x60/g, ''));
      content.push({
        ...(t.type === 'heading'
          ? { type: 'heading', attrs: { level: Math.min(3, t.depth) } }
          : { type: 'paragraph' }),
        content: inline(marked.Lexer.lexInline(text)),
      });
    }
  }
  const renderer = new marked.Renderer();
  const stripMediaText = ({ text }: { text: string }) => text.replaceAll('<', '&lt;');
  renderer.image = stripMediaText;
  renderer.link = stripMediaText;
  const html =
    (typeof previous?.doc.html === 'string'
      ? previous.doc.html
      : previous?.plainText
        ? '<p>' + previous.plainText.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</p>'
        : '') +
    marked.parse(source.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'), {
      async: false,
      renderer,
    });
  return {
    doc: { type: 'doc', html, content: content.length ? content : [{ type: 'paragraph' }] },
    plainText: [previous?.plainText, ...lines].filter(Boolean).join('\n'),
  };
}
const db = store('journal_entry', journalEntrySchema);
const fields = z.object({
  title: z.string(),
  content: z.string().max(60000),
  emotions: journalEntrySchema.shape.emotions.optional(),
  emotionCheckIns: journalEntrySchema.shape.emotionCheckIns,
  aiSummary: journalEntrySchema.shape.aiSummary,
  aiReflection: journalEntrySchema.shape.aiReflection,
  daySummary: journalEntrySchema.shape.daySummary,
  templateId: id.optional(),
  cover: id.optional(),
  sticker: id.optional(),
  toReread: flag.optional(),
});
function emotionFields(
  patch: Pick<z.infer<typeof fields>, 'emotions' | 'emotionCheckIns'>,
  previous?: z.infer<typeof journalEntrySchema>,
) {
  const key = (label: string) => findEmotionGuide(label)?.id ?? label.trim().toLowerCase();
  const emotions = [...(patch.emotions ?? previous?.emotions ?? [])];
  const seen = new Set(emotions.map(key));
  const emotionCheckIns = patch.emotionCheckIns ??
    previous?.emotionCheckIns?.filter((item) => seen.has(key(item.emotion)));
  for (const item of emotionCheckIns ?? []) {
    if (seen.has(key(item.emotion))) continue;
    seen.add(key(item.emotion));
    emotions.push(item.emotion);
  }
  return { emotions, emotionCheckIns };
}

function hasPrivateContent(content: JournalContent) {
  return /p[áa]rrafo\s+privado\s*:/i.test(content.plainText) ||
    /p[áa]rrafo\s+privado/i.test(JSON.stringify(content.doc));
}

export const journalTools = [
  ...crud(
    'journal_template',
    journalTemplateSchema,
    'journal_template',
    'journal_templates',
    'plantilla',
    journalTemplateSchema.pick({ name: true, prompts: true }),
  ),
  ...crud(
    'emotion_item',
    emotionCatalogItemSchema,
    'emotion',
    'emotions',
    'emoción',
    emotionCatalogItemSchema.pick({ label: true }),
  ),
  tool(
    'journal',
    'search_journal',
    'Buscar entradas',
    'read',
    z
      .object({
        query: z.string(),
        emotion: id,
        templateId: id,
        from: z.string().date(),
        to: z.string().date(),
        toReread: flag,
        offset: z.number().int().nonnegative(),
      })
      .partial(),
    async (a, c) =>
      (await db.list(c))
        .filter(
          (e) =>
            !hasPrivateContent(e.content) &&
            (!a.query ||
              (e.title + ' ' + (e.aiSummary ?? e.daySummary ?? '') + ' ' + e.content.plainText)
                .toLowerCase()
                .includes(a.query.toLowerCase())) &&
            (!a.emotion || e.emotions.includes(a.emotion)) &&
            (!a.templateId || e.templateId === a.templateId) &&
            (!a.from || journalDate(e.createdAt) >= a.from) &&
            (!a.to || journalDate(e.createdAt) <= a.to) &&
            (a.toReread === undefined || e.toReread === a.toReread),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(a.offset ?? 0, (a.offset ?? 0) + 20)
        .map(({ id, title, content, createdAt, emotions, aiSummary, daySummary }) => {
          const summary = aiSummary ?? daySummary;
          return {
            id,
            title,
            createdAt,
            emotions,
            ...(summary
              ? { daySummary: summary, hasFullText: content.plainText.length > 0 }
              : { excerpt: content.plainText.slice(0, 180) }),
          };
        }),
  ),
  tool('journal', 'get_journal_entry', 'Leer entrada', 'read', byId, async ({ id }, c) => {
    const { title, content, emotions, toReread, createdAt, templateId, aiSummary, daySummary } = await db.get(c, id);
    if (hasPrivateContent(content)) throw Error();
    const summary = aiSummary ?? daySummary;
    return {
      id,
      title,
      content: content.plainText,
      emotions,
      toReread,
      createdAt,
      templateId,
      ...(summary ? { daySummary: summary } : {}),
    };
  }),
  tool(
    'journal',
    'create_journal_entry',
    'Crear entrada con Markdown y medios por ID',
    'write',
    fields,
    ({ content, cover, sticker, ...a }, c) =>
      db.save(c, {
        id: uuid(),
        createdAt: now(),
        toReread: false,
        ...a,
        ...emotionFields(a),
        content: journalContent(content),
        cover: cover && media(c, cover),
        sticker: sticker && media(c, sticker),
      }),
  ),
  tool(
    'journal',
    'update_journal_entry',
    'Editar entrada o agregar párrafos con append',
    'write',
    fields.partial().extend({ id, append: flag.optional() }),
    async ({ id, append, content, cover, sticker, ...a }, c) => {
      const old = await db.get(c, id);
      return db.save(
        c,
        {
          ...old,
          ...a,
          ...emotionFields(a, old),
          cover: cover ? media(c, cover) : old.cover,
          sticker: sticker ? media(c, sticker) : old.sticker,
          content:
            content === undefined ? old.content : journalContent(content, append ? old.content : undefined),
        },
        old,
      );
    },
  ),
  tool('journal', 'delete_journal_entry', 'Eliminar entrada', 'destructive', byId, db.del),
  tool(
    'journal',
    'get_emotion_patterns',
    'Consultar patrones emocionales, detonantes y qué ayuda',
    'read',
    z.object({
      range: z.enum(['14d', '30d', '90d', 'all']).default('30d'),
      emotion: z.string().max(80).optional(),
      trigger: z.string().max(80).optional(),
    }),
    async (args, c) => {
      const entries = (await db.list(c)).filter(
        (e) => !hasPrivateContent(e.content),
      );
      const report = buildEmotionAnalytics(entries, args.range);
      const emotionFilter = args.emotion?.trim().toLowerCase();
      const triggerFilter = args.trigger?.trim().toLowerCase();
      return {
        range: report.range,
        totalCheckIns: report.totalCheckIns,
        daysWithCheckIns: report.daysWithCheckIns,
        drainingTriggers: report.drainingTriggers.filter(
          (t) => !triggerFilter || t.trigger.toLowerCase().includes(triggerFilter),
        ).map(({ trigger, count, dayCount, emotions, topSignals, helpedBy }) => ({ trigger, count, dayCount, emotions, topSignals, helpedBy })),
        groundingTriggers: report.groundingTriggers.filter(
          (t) => !triggerFilter || t.trigger.toLowerCase().includes(triggerFilter),
        ).map(({ trigger, count, dayCount, emotions, topSignals, helpedBy }) => ({ trigger, count, dayCount, emotions, topSignals, helpedBy })),
        emotionProfiles: report.emotionProfiles.filter(
          (e) => !emotionFilter || e.label.toLowerCase().includes(emotionFilter),
        ).map(({ label, count, topSignals, topTriggers, helpedBy }) => ({ label, count, topSignals, topTriggers, helpedBy })),
        frequentSignals: report.frequentSignals,
        unsureCount: report.unsureCount,
      };
    },
  ),
];
