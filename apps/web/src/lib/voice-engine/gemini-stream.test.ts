import { describe, expect, it } from 'vitest';
import { parseGeminiEvents } from './gemini-stream';

function source() {
  const encoder = new TextEncoder();
  let writer!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(c) { writer = c; } });
  return {
    reader: parseGeminiEvents(stream).getReader(),
    send: (text: string) => writer.enqueue(encoder.encode(text)),
    close: () => writer.close(),
  };
}

describe('Gemini live PCM', () => {
  it('starts before the response ends and handles arbitrary network boundaries', async () => {
    const { reader, send, close } = source();
    const audio = 'data: {"event_type":"step.delta","delta":{"type":"audio","data":"AQID"}}';
    send('event: step.delta\r\n' + audio.slice(0, 24));
    send(audio.slice(24) + '\r\n\r');
    send('\n');
    expect((await reader.read()).value).toEqual(new Uint8Array([1, 2, 3]));
    send(audio + '\n\ndata: [DONE]');
    close();
    expect((await reader.read()).value).toEqual(new Uint8Array([1, 2, 3]));
    expect((await reader.read()).done).toBe(true);
  });

  it('reports failed or empty streams instead of caching silence', async () => {
    for (const payload of ['[DONE]', '{"event_type":"error"}']) {
      const { reader, send, close } = source();
      send('data: ' + payload);
      close();
      await expect(reader.read()).rejects.toThrow('Gemini');
    }
  });
});
