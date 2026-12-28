import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS, DEFAULT_VOICE_SETTINGS, WORKOUT_CUES, type VoiceSettings } from '@laifos/core';
import {
  coachPackPrompt,
  coachSystemPrompt,
  generateWorkoutPhrases,
  parseCoachPack,
  parsePhrases,
  phrasePrompt,
} from '../src/lib/voice-engine/workout-phrases';
import { applyFishDeliveryStyle } from '../src/lib/voice-engine/providers';
import { orderedPrepTargets } from '../src/lib/voice-engine/prep-targets';
import { getVoicePrepSnapshot, startVoicePrep } from '../src/lib/voice-engine/voice-prep-manager';
import { createWorkoutVoiceRuntime } from '../src/lib/voice-engine/workout-voice-runtime';
import { buildVoiceCacheKey, clearVoiceAudioCache, putCachedClip } from '../src/lib/voice-engine/audio-cache';

const slots = [WORKOUT_CUES.start, WORKOUT_CUES.rest];
const pcm = new Uint8Array(4800).fill(1);
const voice: VoiceSettings = {
  ...DEFAULT_VOICE_SETTINGS, provider: 'fish', providerOrder: ['fish', 'gemini', 'device'], fishApiKey: 'fixture',
};

describe('workout phrase pipeline', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await clearVoiceAudioCache();
  });

  it('rejects incomplete or duplicate prompts', () => {
    expect(parsePhrases('{"1":"Vamos"}', slots)).toBeNull();
    expect(parsePhrases('{"1":"Vamos","2":"Vamos"}', slots)).toBeNull();
  });

  it('tries the next text model and sends only the approved lines to TTS once', async () => {
    const models: string[] = [];
    const spoken: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (body.action === 'tts') {
        spoken.push(body.text);
        return new Response(pcm, { headers: { 'content-type': 'audio/pcm' } });
      }
      models.push(body.model);
      const content = models.length === 1 ? '{}' : '{"1":"Empieza ahora","2":"Toma un descanso"}';
      return Response.json({ choices: [{ message: { role: 'assistant', content } }] });
    });
    const cueOverrides = await generateWorkoutPhrases({
      ...DEFAULT_USER_SETTINGS, aiProviders: { openai: { enabled: true, apiKey: 'fixture' } },
      aiFallbackChain: ['first', 'second'].map(model => ({ model, id: model, provider: 'openai', enabled: true })),
    }, slots, phrasePrompt(slots, 'natural'), new AbortController().signal);
    expect(models).toEqual(['first', 'second']);
    expect(spoken).toEqual([]);
    const [target] = orderedPrepTargets({ ...voice, cueOverrides }, [], '');
    for (let i = 0; i < 2; i++) {
      expect(startVoicePrep(target!, slots)).toBe(true);
      await vi.waitFor(() => expect(getVoicePrepSnapshot().notice).toBe('Avisos listos.'));
    }
    expect(spoken).toEqual(['Empieza ahora', 'Toma un descanso']);
  });

  it('uses prepared audio in priority order even without keys or with a private device detail', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const cue = WORKOUT_CUES.rest;
    const line = 'Pausa breve';
    const rt = createWorkoutVoiceRuntime({ workerBase: '', voiceSettings: {
      ...voice, fishApiKey: undefined, geminiVoice: 'Kore', cueOverrides: { [cue]: line },
    } });
    await putCachedClip(buildVoiceCacheKey('gemini', 'Kore', line), pcm, cue);
    const play = () => rt.speak(cue, { priority: 'critical', deviceText: 'Private exercise' });
    await play();
    expect(rt.getEngineLabel()).toContain('Gemini');
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', line), pcm, cue);
    await play();
    expect(rt.getEngineLabel()).toContain('Fish');
    expect(request).not.toHaveBeenCalled();
    rt.dispose();
  });

  it('formats Fish S3 Pro delivery tags and parses coach packs with cheers', () => {
    expect(applyFishDeliveryStyle('Respira y sostén.', 'calmado y cercano')).toBe('[calmado y cercano] Respira y sostén.');
    expect(applyFishDeliveryStyle('[calm] Respira.', 'firme')).toBe('[calm] Respira.');
    expect(applyFishDeliveryStyle('Respira.', '')).toBe('Respira.');

    expect(coachSystemPrompt('Háblame como un amigo colombiano.')).toContain('amigo colombiano');
    expect(coachPackPrompt(slots, true, 'calmado')).toContain('"cheers"');

    const parsed = parseCoachPack(
      JSON.stringify({
        '1': 'Arranca firme',
        '2': 'Suelta un minuto',
        cheers: ['Buen ritmo, sigue ahí.', 'Respira y sostén.', 'Controla la bajada.'],
      }),
      slots,
      true,
    );
    expect(parsed?.cues[WORKOUT_CUES.start]).toBe('Arranca firme');
    expect(parsed?.cheers).toHaveLength(3);
  });
});
