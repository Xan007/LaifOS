import { VoiceProviderError } from './providers';

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function stripWavHeaderIfPresent(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 44) return bytes;
  const isRiff =
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  if (!isRiff) return bytes;
  // Find "data" chunk offset
  let offset = 12;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(
      bytes[offset]!,
      bytes[offset + 1]!,
      bytes[offset + 2]!,
      bytes[offset + 3]!,
    );
    const size = view.getUint32(offset + 4, true);
    if (id === 'data') {
      return bytes.subarray(offset + 8, Math.min(bytes.length, offset + 8 + size));
    }
    offset += 8 + size;
  }
  return bytes.subarray(44);
}

interface GeminiInteractionsResponse {
  output_audio?: { data?: string; mime_type?: string };
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; data?: string; mime_type?: string }>;
  }>;
  error?: { message?: string };
}

export async function synthesizeGeminiStream(params: {
  apiKey: string;
  voiceName?: string;
  text: string;
  style?: string;
  signal?: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: {
      'x-goog-api-key': params.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gemini-3.8-flash-lite-tts',
      stream: true,
      store: false,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: params.text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: params.style ?? 'Neutral, concise Spanish timer. Read only the words provided.',
                },
              ],
            },
          ],
        },
      ],
      response_format: {
        type: 'audio',
      },
      generation_config: {
        speech_config: [{ voice: params.voiceName?.trim() || 'Kore' }],
      },
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const msg =
      res.status === 401 || res.status === 403
        ? 'La clave de Google AI Studio no es válida para TTS.'
        : res.status === 429
          ? 'Google AI Studio alcanzó su límite temporal.'
          : res.status === 400
            ? 'Gemini rechazó la prueba. Prueba con Kore y comprueba el acceso a Gemini TTS.'
            : `Gemini TTS respondió HTTP ${res.status}.`;
    throw new VoiceProviderError(msg, res.status, 'GEMINI_TTS_ERROR');
  }

  if (res.body && res.headers.get('content-type')?.includes('text/event-stream')) {
    return parseGeminiEvents(res.body);
  }
  const data = (await res.json()) as GeminiInteractionsResponse;
  let audioB64 = data.output_audio?.data;
  if (!audioB64 && Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (const item of step.content) {
        if (item.type === 'audio' && item.data) {
          audioB64 = item.data;
        }
      }
    }
  }
  if (!audioB64) {
    throw new VoiceProviderError('Gemini TTS no devolvió audio.', 502, 'GEMINI_TTS_EMPTY');
  }
  const bytes = stripWavHeaderIfPresent(base64ToBytes(audioB64));
  return new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } });
}


export function parseGeminiEvents(body: ReadableStream<Uint8Array>) {
  let pending = '';
  let received = false;

  function emit(record: string, controller: TransformStreamDefaultController<Uint8Array>) {
    const payload = record.split(/\r?\n/).filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trim()).join('\n');
    if (!payload || payload === '[DONE]') return;
    const event = JSON.parse(payload) as {
      event_type?: string;
      error?: unknown;
      delta?: { type?: string; data?: string };
    };
    if (event.error || event.event_type === 'error' || event.event_type === 'interaction.failed') {
      throw new VoiceProviderError('Gemini interrumpió el audio.');
    }
    if (event.event_type === 'step.delta' && event.delta?.type === 'audio' && event.delta.data) {
      controller.enqueue(base64ToBytes(event.delta.data));
      received = true;
    }
  }

  const decoder = new TextDecoder();
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const records = (pending + decoder.decode(chunk, { stream: true })).split(/\r?\n\r?\n/);
      pending = records.pop() ?? '';
      for (const record of records) emit(record, controller);
    },
    flush(controller) {
      pending += decoder.decode();
      if (pending) emit(pending, controller);
      if (!received) throw new VoiceProviderError('Gemini no devolvió audio.');
    },
  }));
}
