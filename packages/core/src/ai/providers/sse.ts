import type { AiToolCall } from '../tools/types.ts';

/**
 * Reads a Server-Sent Events stream line by line, invoking `onData` with each
 * `data:` payload string until EOF or `[DONE]`.
 */
export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onData: (payload: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        onData(payload);
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith('data:')) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== '[DONE]') onData(payload);
    }
  } finally {
    reader.releaseLock();
  }
}

export interface StreamToolCallBuilder {
  id: string;
  name: string;
  args: string;
}

export function finalizeToolCalls(builders: Map<number, StreamToolCallBuilder>): AiToolCall[] | undefined {
  if (builders.size === 0) return undefined;
  const calls: AiToolCall[] = [];
  for (const [, entry] of [...builders.entries()].sort(([a], [b]) => a - b)) {
    if (!entry.name) continue;
    let input: unknown = {};
    if (entry.args.trim()) {
      try {
        input = JSON.parse(entry.args);
      } catch {
        input = {};
      }
    }
    calls.push({ id: entry.id || `call_${calls.length}`, name: entry.name, input });
  }
  return calls.length > 0 ? calls : undefined;
}
