import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { EntityType } from '../../schemas/index.ts';
import type { AiToolDefinition, LaifosAgentContext as C } from './types.ts';
export const id = z.string().min(1).max(128),
  byId = z.object({ id }),
  empty = z.object({}),
  flag = z.boolean(),
  text = z.string().trim().min(1).max(280);
export const uuid = () => crypto.randomUUID(),
  now = () => new Date().toISOString(),
  today = () => new Date().toLocaleDateString('sv-SE');
export function need<T>(v: T | undefined | null) {
  if (v == null) throw Error();
  return v;
}
export function tool<S extends z.AnyZodObject>(
  category: string,
  name: string,
  description: string,
  risk: AiToolDefinition['risk'],
  schema: S,
  fn: (a: z.output<S>, ctx: C) => Promise<unknown>,
): AiToolDefinition {
  const inputSchema = schema.strict();
  const strippedKeywords = new Set([
    '$schema',
    'additionalProperties',
    'default',
    'pattern',
    'format',
    'exclusiveMinimum',
    'exclusiveMaximum',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'minItems',
    'maxItems',
    'const',
    'uniqueItems',
    'propertyNames',
  ]);
  const jsonSchema = JSON.parse(
    JSON.stringify(zodToJsonSchema(inputSchema, { $refStrategy: 'none' }), (k, v) =>
      strippedKeywords.has(k) ? undefined : v,
    ),
  );
  return {
    category,
    name,
    description,
    risk,
    inputSchema,
    jsonSchema,
    async execute(input, c) {
      return { data: await fn(inputSchema.parse(input), c) };
    },
  };
}
export function store<T extends { id: string }>(type: EntityType, schema: z.ZodType<T, z.ZodTypeDef, unknown>) {
  const list = (c: C) => c.repo.list(type, schema);
  const get = async (c: C, key: string) => need(await c.repo.get(type, schema, key));
  async function save(c: C, value: unknown, previous?: T, remove = false) {
    const updatedAt = now();
    const next = schema.parse({
      ...z.record(z.unknown()).parse(value),
      updatedAt,
      ...(remove ? { deletedAt: updatedAt } : {}),
    });
    const repo = c.repo;
    const current = (deleted: boolean) => repo.get(type, schema, next.id, { includeDeleted: deleted });
    const check = async (expected?: T, deleted = false) => {
      await c.ui('canWrite', { type, id: next.id });
      const iv = await repo.recordIv(next.id);
      if (JSON.stringify(await current(deleted)) !== JSON.stringify(expected ?? null)) throw Error();
      return iv;
    };
    const expectedIv = await check(previous);
    c.signal.throwIfAborted();
    await repo.put(type, schema, next, { updatedAt, expectedIv, deletedAt: remove ? updatedAt : null });
    c.remember(async () => {
      const expectedIv = await check(next, remove);
      const stamp = now();
      await repo.put(type, schema, previous ?? next, {
        updatedAt: stamp,
        expectedIv,
        deletedAt: previous ? null : stamp,
      });
      await c.changed(type);
    });
    await c.changed(type);
    return { id: next.id };
  }
  async function update(c: C, key: string, patch: Partial<T>) {
    const prev = await get(c, key);
    return save(c, { ...prev, ...patch }, prev);
  }
  async function del({ id }: { id: string }, c: C) {
    const prev = await get(c, id);
    return save(c, prev, prev, true);
  }
  return { list, get, save, update, del };
}
export function crud<T extends { id: string }, S extends z.ZodRawShape>(
  type: EntityType,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  name: string,
  plural: string,
  label: string,
  fields: z.ZodObject<S>,
  defaults: object = {},
) {
  const db = store(type, schema);
  return [
    tool(type, 'list_' + plural, 'Consultar ' + label, 'read', empty, (_, c) => db.list(c)),
    tool(type, 'create_' + name, 'Crear ' + label, 'write', fields, (a, c) =>
      db.save(c, { id: uuid(), createdAt: now(), ...defaults, ...a }),
    ),
    tool(type, 'update_' + name, 'Editar ' + label, 'write', fields.partial().extend({ id }), (a, c) =>
      db.update(c, id.parse(a.id), a as Partial<T>),
    ),
    tool(type, 'delete_' + name, 'Eliminar ' + label, 'destructive', byId, db.del),
  ];
}
export function media(c: C, key: string) {
  return need(c.media.get(key));
}
