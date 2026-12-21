import { describe, expect, it } from 'vitest';
import { callOpenAiCompatible } from '../src/ai/providers/openai-compatible.ts';
import { callGemini } from '../src/ai/providers/gemini.ts';

function sseResponse(events: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const evt of events) controller.enqueue(encoder.encode(`data: ${evt}\n\n`));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

describe('AI SSE streaming (Groq / OpenAI-compatible & Gemini)', () => {
  it('streams incremental text tokens and tool calls from Groq / OpenAI-compatible', async () => {
    const tokens: string[] = [];
    const fetchFn: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { stream?: boolean };
      expect(body.stream).toBe(true);
      return sseResponse([
        JSON.stringify({ choices: [{ delta: { content: 'Hola ' } }] }),
        JSON.stringify({ choices: [{ delta: { content: 'tranquilo.' } }] }),
        JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'list_', arguments: '{"a":' } }] } }],
        }),
        JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'plans', arguments: '1}' } }] } }],
        }),
        '[DONE]',
      ]);
    };

    const result = await callOpenAiCompatible({
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
      apiKey: 'test-key',
      baseUrl: 'https://api.groq.com/openai/v1',
      request: {
        messages: [{ role: 'user', content: 'hola' }],
        onToken: (t) => tokens.push(t),
      },
      signal: new AbortController().signal,
      fetchFn,
    });

    expect(tokens).toEqual(['Hola ', 'tranquilo.']);
    expect(result.content).toBe('Hola tranquilo.');
    expect(result.toolCalls).toEqual([{ id: 'c1', name: 'list_plans', input: { a: 1 } }]);
  });

  it('streams incremental text tokens and function calls from Gemini', async () => {
    const tokens: string[] = [];
    let requestedUrl = '';
    const fetchFn: typeof fetch = async (url) => {
      requestedUrl = String(url);
      return sseResponse([
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Paso ' }] } }] }),
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a paso.' }] } }] }),
        JSON.stringify({
          candidates: [{ content: { parts: [{ functionCall: { name: 'list_habits', args: {} } }] } }],
        }),
      ]);
    };

    const result = await callGemini({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'test-key',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      request: {
        messages: [{ role: 'user', content: 'hola' }],
        onToken: (t) => tokens.push(t),
      },
      signal: new AbortController().signal,
      fetchFn,
    });

    expect(requestedUrl).toContain(':streamGenerateContent?alt=sse');
    expect(tokens).toEqual(['Paso ', 'a paso.']);
    expect(result.content).toBe('Paso a paso.');
    expect(result.toolCalls).toEqual([{ id: 'gemini_0', name: 'list_habits', input: {} }]);
  });
});
