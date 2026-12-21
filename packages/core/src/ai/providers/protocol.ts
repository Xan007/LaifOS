import { z } from 'zod';
import type { AiChatRequest } from '../types.ts';
import type { AiToolCall } from '../tools/types.ts';

type Format = 'openai' | 'gemini' | 'anthropic';

function hasProperties(schema: unknown): boolean {
  if (!schema || typeof schema !== 'object') return false;
  const props = (schema as { properties?: unknown }).properties;
  return Boolean(props && typeof props === 'object' && Object.keys(props).length > 0);
}

export function wire(r: AiChatRequest, format: Format) {
  const tools = r.toolChoice === 'none' ? undefined : r.tools?.length ? r.tools : undefined;
  const declarations = tools?.map(({ name, description, jsonSchema: parameters }) => ({
    name,
    description,
    parameters,
  }));

  if (format === 'openai') {
    const json = Boolean(tools && r.jsonProtocol);
    const messages: unknown[] = [];
    const prompt =
      (r.systemPrompt ?? '') +
      (json
        ? '\nReturn JSON only: {"calls":[{"name":"...","input":{}}]} or {"answer":"..."}. Available functions: ' +
          JSON.stringify(declarations)
        : '');
    if (prompt.trim()) messages.push({ role: 'system', content: prompt.trim() });

    for (const m of r.messages) {
      if (json && (m.role === 'tool' || m.toolCalls)) {
        messages.push({
          role: m.role === 'tool' ? 'user' : 'assistant',
          content: JSON.stringify(
            m.role === 'tool' ? { result: m.result, name: m.name } : { calls: m.toolCalls },
          ),
        });
      } else if (m.role === 'tool') {
        messages.push({
          role: 'tool',
          tool_call_id: m.toolCallId,
          content: typeof m.result === 'string' ? m.result : JSON.stringify(m.result),
        });
      } else if (m.toolCalls?.length) {
        messages.push({
          role: m.role,
          content: m.content || null,
          tool_calls: m.toolCalls.map((c) => ({
            type: 'function',
            id: c.id,
            function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) },
          })),
        });
      } else if (m.content) {
        messages.push({
          role: m.role,
          content: m.content,
        });
      }
    }

    return {
      messages,
      ...(json
        ? { response_format: { type: 'json_object' } }
        : declarations
          ? { tools: declarations.map((f) => ({ type: 'function', function: f })), tool_choice: 'auto' }
          : {}),
    };
  }

  const google = format === 'gemini';
  const turns: { role: string; blocks: unknown[] }[] = [];

  for (const m of r.messages) {
    if (m.role === 'tool') {
      const block = google
        ? { functionResponse: { name: m.name, response: { result: m.result } } }
        : {
            type: 'tool_result',
            tool_use_id: m.toolCallId,
            content: typeof m.result === 'string' ? m.result : JSON.stringify(m.result),
            is_error: m.isError,
          };
      if (turns.at(-1)?.role === 'user') turns.at(-1)!.blocks.push(block);
      else turns.push({ role: 'user', blocks: [block] });
    } else {
      const blocks: unknown[] = m.content
        ? [google ? { text: m.content } : { type: 'text', text: m.content }]
        : [];
      for (const c of m.toolCalls ?? []) {
        if (google) {
          const part: Record<string, unknown> = {
            functionCall: { name: c.name, args: c.input ?? {} },
            thoughtSignature: c.signature || 'skip_thought_signature_validator',
          };
          blocks.push(part);
        } else {
          blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.input ?? {} });
        }
      }
      if (blocks.length === 0) continue;
      turns.push({ role: m.role === 'assistant' && google ? 'model' : m.role, blocks });
    }
  }

  if (google) {
    const geminiDecls = declarations?.map(({ name, description, parameters }) =>
      hasProperties(parameters) ? { name, description, parameters } : { name, description },
    );
    return {
      contents: turns.map(({ role, blocks: parts }) => ({ role, parts })),
      ...(geminiDecls ? { tools: [{ functionDeclarations: geminiDecls }] } : {}),
    };
  }

  return {
    messages: turns.map(({ role, blocks: content }) => ({ role, content })),
    ...(declarations
      ? {
          tools: declarations.map(({ name, description, parameters }) => ({
            name,
            description,
            input_schema: parameters,
          })),
        }
      : {}),
  };
}

const id = z.string().min(1).max(256).optional(),
  name = z.string().regex(/^[\w-]{1,80}$/);

function parse(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export function decode(raw: unknown, format: Format, json = false) {
  let content = '';
  const toolCalls: AiToolCall[] = [];
  function add(n: string, input: unknown, i?: string, signature?: string) {
    toolCalls.push({ name: n, input, id: i ?? crypto.randomUUID(), ...(signature ? { signature } : {}) });
  }

  if (format === 'openai') {
    const message = z
      .object({
        choices: z.array(
          z.object({
            message: z.object({
              content: z.string().nullish(),
              tool_calls: z
                .array(
                  z.object({
                    id,
                    function: z.object({ name, arguments: z.union([z.string(), z.record(z.unknown())]) }),
                  }),
                )
                .nullish(),
            }),
          }),
        ),
      })
      .parse(raw).choices[0]?.message;
    content = message?.content ?? '';
    if (json) {
      const result = z
        .object({
          calls: z.array(z.object({ name, input: z.record(z.unknown()) })).optional(),
          answer: z.string().optional(),
        })
        .parse(parse(content));
      content = result.answer ?? '';
      result.calls?.forEach((c) => add(c.name, c.input));
    } else {
      message?.tool_calls?.forEach((c) =>
        add(
          c.function.name,
          typeof c.function.arguments === 'string' ? parse(c.function.arguments) : c.function.arguments,
          c.id,
        ),
      );
    }
  } else if (format === 'anthropic') {
    for (const b of z
      .object({
        content: z.array(
          z.object({
            type: z.string(),
            text: z.string().optional(),
            id,
            name: name.optional(),
            input: z.unknown(),
          }),
        ),
      })
      .parse(raw).content) {
      if (b.type === 'tool_use') add(name.parse(b.name), b.input, b.id);
      if (b.type === 'text') content += b.text ?? '';
    }
  } else {
    const part = z.object({
      text: z.string().optional(),
      thoughtSignature: z.string().optional(),
      thought_signature: z.string().optional(),
      functionCall: z.object({ name, args: z.unknown(), id }).optional(),
    });
    for (const p of z
      .object({ candidates: z.array(z.object({ content: z.object({ parts: z.array(part) }) })) })
      .parse(raw).candidates[0]?.content.parts ?? []) {
      if (p.functionCall) {
        add(
          p.functionCall.name,
          p.functionCall.args ?? {},
          p.functionCall.id,
          p.thoughtSignature ?? p.thought_signature,
        );
      } else {
        content += p.text ?? '';
      }
    }
  }

  return { content: content.trim(), ...(toolCalls.length ? { toolCalls } : {}) };
}
