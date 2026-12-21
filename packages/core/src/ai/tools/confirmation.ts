import { z } from 'zod';
import { EntityProfile } from '@laifos/entities';
import {
  boundarySchema,
  emotionCatalogItemSchema,
  habitSchema,
  journalEntrySchema,
  journalTemplateSchema,
  phraseSchema,
  planSchema,
  todoItemSchema,
} from '../../schemas/index.ts';
import type { LaifosAgentContext } from './types.ts';

// This label stays in the local confirmation dialog.
export async function confirmationTarget({ repo }: LaifosAgentContext, name: string, input: unknown) {
  const { id } = z.object({ id: z.string().optional() }).parse(input);
  if (name === 'clear_completed_todos')
    return (await repo.list('todo_item', todoItemSchema))
      .filter((t) => t.done)
      .map((t) => t.text)
      .join('\n');
  if (!id) return;
  if (name.includes('todo')) return (await repo.get('todo_item', todoItemSchema, id))?.text;
  if (name.includes('plan')) return (await repo.get('plan', planSchema, id))?.title;
  if (name.includes('entity')) return (await repo.get('entity', EntityProfile, id))?.name;
  if (name.includes('habit')) return (await repo.get('habit', habitSchema, id))?.name;
  if (name.includes('phrase')) return (await repo.get('phrase', phraseSchema, id))?.text;
  if (name.includes('boundary')) return (await repo.get('boundary', boundarySchema, id))?.text;
  if (name.includes('template')) return (await repo.get('journal_template', journalTemplateSchema, id))?.name;
  if (name.includes('emotion')) return (await repo.get('emotion_item', emotionCatalogItemSchema, id))?.label;
  if (name.includes('journal_entry')) return (await repo.get('journal_entry', journalEntrySchema, id))?.title;
}
