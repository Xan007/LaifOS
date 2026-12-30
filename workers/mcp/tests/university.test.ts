import { expect, it } from 'vitest';
import { campusSchema, type Campus } from '@laifos/core';
import { CORE_MCP_TOOLS, MCP_CATALOG, toolCatalog } from '../src/mcp/tools.ts';
import { createFakeRepo } from './training-timersFixtures.ts';

it('reads campus-private directly, falls back to campus-shared, and upserts classes/links/stage', async () => {
  const repo = createFakeRepo();
  const getTool = CORE_MCP_TOOLS.find((t) => t.name === 'laifos_university_get')!;
  const upsertTool = CORE_MCP_TOOLS.find((t) => t.name === 'laifos_university_upsert')!;

  // Initially empty
  expect(await getTool.execute(repo, {})).toEqual({
    classes: [],
    links: [],
    term: null,
    tasks: [],
    stages: [],
    updatedAt: null,
    stage: null,
  });

  // Fallback to legacy campus-shared if campus-private is absent
  const updatedAt = new Date().toISOString();
  const shared: Campus = {
    id: 'campus-shared',
    updatedAt,
    links: [{ id: 'l0', title: 'Campus', url: 'https://campus.universidad.edu.co' }],
    classes: [{ id: 'c0', title: 'Cálculo', day: 0, start: '08:00', end: '10:00', room: 'B-204', teacher: 'Morales' }],
  };
  await repo.put('campus', campusSchema, shared);
  expect(await getTool.execute(repo, {})).toMatchObject({
    classes: shared.classes,
    links: shared.links,
    stage: null,
  });

  // Upsert class, link, and stage directly into campus-private / current-stage
  const createdClass = (await upsertTool.execute(repo, {
    action: 'upsert_class',
    id: 'c1',
    title: 'Física',
    day: 1,
    start: '14:00',
    end: '16:00',
    room: '405-102',
    teacher: 'Rojas',
  })) as { classSlot: { id: string } };
  expect(createdClass.classSlot.id).toBe('c1');

  await upsertTool.execute(repo, {
    action: 'upsert_link',
    id: 'l1',
    title: 'SIAU',
    url: 'https://siau.universidad.edu.co',
  });

  await upsertTool.execute(repo, {
    action: 'set_stage',
    title: 'Semestre 2026-2',
    start: '2026-11-23',
    end: '2027-03-15',
  });

  const fetched = (await getTool.execute(repo, {})) as {
    classes: Array<{ id: string }>;
    links: Array<{ id: string }>;
    stage: { title: string } | null;
  };
  expect(fetched.classes.map((c) => c.id)).toEqual(['c0', 'c1']);
  expect(fetched.links.map((l) => l.id)).toEqual(['l0', 'l1']);
  expect(fetched.stage?.title).toBe('Semestre 2026-2');

  // Delete class, link, and stage
  await upsertTool.execute(repo, { action: 'delete_class', id: 'c1' });
  await upsertTool.execute(repo, { action: 'delete_link', id: 'l1' });
  await upsertTool.execute(repo, { action: 'set_stage', delete: true });

  expect(await getTool.execute(repo, {})).toMatchObject({
    classes: shared.classes,
    links: shared.links,
    stage: null,
  });
});

it('limits discovery to granted actions', () => {
  expect(toolCatalog(new Set())).toEqual([]);
  const reads = toolCatalog(new Set(['laifos:read']));
  expect(reads.map(t => t.name)).toContain('laifos_university_get');
  expect(reads.every(t => t.annotations.readOnlyHint)).toBe(true);
});

it('links exact course names and preserves omitted class fields', async () => {
  const repo = createFakeRepo();
  const call = (name: string, args: Record<string, unknown>) =>
    CORE_MCP_TOOLS.find(t => t.name === 'laifos_' + name)!.execute(repo, args);
  await call('university_upsert', {
    action: 'upsert_class', id: 'sample', title: 'Arte', room: 'A', teacher: 'T',
    day: 0, start: '09:00', end: '10:00',
  });
  await call('university_upsert', { action: 'upsert_class', id: 'sample', room: 'B' });
  await call('todo_create', { text: 'Boceto', course: ' ARTE ' });
  await call('todo_create', { text: 'Otra', course: 'Arte II' });
  const result = await call('university_get', { course: 'arte' });
  expect(result).toEqual({
    classes: [expect.objectContaining({ title: 'Arte', room: 'B', teacher: 'T', day: 0 })],
    tasks: [expect.objectContaining({ text: 'Boceto' })],
  });
  expect(await call('university_get', { day: 1 })).toEqual({ classes: [] });
  expect(await call('university_get', { section: 'tasks', course: 'Arte II' }))
    .toEqual({ tasks: [expect.objectContaining({ text: 'Otra' })] });
  await expect(call('university_get', { day: 7 })).rejects.toThrow();
  await expect(call('todo_create', { text: 'Boceto', materia: 'Arte' })).rejects.toThrow();
});

it('matches Spanish accents exactly, preserves partial term edits, and indexes campus in search and today', async () => {
  const repo = createFakeRepo();
  const call = (name: string, args: Record<string, unknown>) =>
    CORE_MCP_TOOLS.find(t => t.name === 'laifos_' + name)!.execute(repo, args);

  await call('university_upsert', {
    action: 'upsert_class',
    id: 'calc-1',
    title: 'Cálculo',
    room: 'Bloque B-204',
    teacher: 'Prof. Morales',
    day: 0,
    start: '08:00',
    end: '10:00',
  });
  await call('university_upsert', {
    action: 'upsert_class',
    id: 'calc-2',
    title: 'Cálculo II',
    room: 'Bloque C-101',
    day: 2,
    start: '10:00',
    end: '12:00',
  });
  await call('university_upsert', {
    action: 'upsert_link',
    id: 'lnk-1',
    title: 'SIAU',
    url: 'https://siau.ejemplo.edu',
  });
  await call('todo_create', { text: 'Taller de límites', course: 'Cálculo' });
  await call('todo_create', { text: 'Series', course: 'Cálculo II' });

  const exactAccentless = await call('university_get', { course: 'calculo' });
  expect(exactAccentless).toEqual({
    classes: [expect.objectContaining({ id: 'calc-1', title: 'Cálculo' })],
    tasks: [expect.objectContaining({ text: 'Taller de límites' })],
  });

  await call('university_upsert', {
    action: 'set_term',
    start: '2026-08-01',
    end: '2026-12-01',
    periods: [{ start: '2026-08-01', end: '2026-12-01' }],
  });
  await call('university_upsert', {
    action: 'set_term',
    periods: [
      { start: '2026-08-01', end: '2026-09-30' },
      { start: '2026-10-01', end: '2026-12-01' },
    ],
  });
  const termOnly = (await call('university_get', { section: 'term' })) as {
    term: { start: string; end: string; periods: unknown[] };
  };
  expect(termOnly.term.start).toBe('2026-08-01');
  expect(termOnly.term.periods).toHaveLength(2);

  const searchTeacher = (await call('search', { query: 'Morales' })) as {
    results: Array<{ type: string; id: string }>;
  };
  expect(searchTeacher.results.some((r) => r.type === 'university_class' && r.id === 'calc-1')).toBe(true);
  const searchLink = (await call('search', { query: 'SIAU' })) as {
    results: Array<{ type: string; id: string }>;
  };
  expect(searchLink.results.some((r) => r.type === 'university_link' && r.id === 'lnk-1')).toBe(true);
});

it('exports Gemini-compatible JSON schemas and full MCP annotations for every tool', () => {
  const unsupportedKeys = new Set([
    'additionalProperties',
    'minLength',
    'maxLength',
    'minProperties',
    'maxProperties',
    'uniqueItems',
  ]);
  const walk = (node: unknown, path: string) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((entry, idx) => walk(entry, `${path}[${idx}]`));
      return;
    }
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      expect(unsupportedKeys.has(key), `Unsupported JSON schema key "${key}" at ${path}`).toBe(false);
      walk(value, `${path}.${key}`);
    }
  };

  for (const tool of MCP_CATALOG) {
    expect(tool.name).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(tool.description.length).toBeGreaterThan(10);
    expect(tool.annotations).toEqual({
      readOnlyHint: expect.any(Boolean),
      destructiveHint: expect.any(Boolean),
      idempotentHint: expect.any(Boolean),
      openWorldHint: false,
    });
    walk(tool.inputSchema, tool.name);
  }
  expect(MCP_CATALOG.find((t) => t.name === 'laifos_todo_create')?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  });
});
