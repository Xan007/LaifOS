import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS, DEFAULT_VOICE_SETTINGS, DEFAULT_WORKOUT_VOICE_PREFS,
  workoutCueList, type TtsProvider,
} from '@laifos/core';
import { workoutHits } from '../src/lib/workout-audio';
import { VoicePage } from '../src/features/settings/VoicePage';
import { WorkoutVoicePopover } from '../src/features/training/WorkoutVoicePopover';
import { createWorkoutVoiceRuntime } from '../src/lib/voice-engine/workout-voice-runtime';
import { clearVoiceAudioCache, getVoiceAudioCacheStats } from '../src/lib/voice-engine/audio-cache';

function page(provider: TtsProvider) {
  const settings = { ...DEFAULT_USER_SETTINGS, voice: { ...DEFAULT_VOICE_SETTINGS, provider } };
  return renderToStaticMarkup(<VoicePage settings={settings} onSave={async () => {}}
    onDirtyChange={() => {}} onIntegrations={() => {}} />);
}

describe('workout audio controls', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await clearVoiceAudioCache();
  });

  it('shows global Motor de voz, collapsed providers disclosure, module tabs (Entreno/Cocina), and 3 Entreno profiles', () => {
    const fish = page('fish');
    expect(fish).toContain('Motor de voz');
    expect(fish).toContain('Probar voz');
    expect(fish).toContain('Proveedores y voz');
    expect(fish).toContain('Entreno');
    expect(fish).toContain('Cocina');
    expect(fish).toContain('Guía completa');
    expect(fish).toContain('Solo avisos cortos');
    expect(fish).toContain('Silencio');
    expect(page('device')).toContain('Voz del sistema');

    // Removed clutter must not appear
    expect(fish).not.toContain('Porras');
    expect(fish).not.toContain('Prompt del entrenador');
    expect(fish).not.toContain('Entonación');
    expect(fish).not.toContain('Personalizar señales');
    expect(fish).not.toContain('Frases con IA');
    expect(fish).not.toContain('key-fish-audio');
    expect(page('gemini')).not.toContain('key-gemini-tts');
    expect(fish).not.toContain('<select');
  });

  it('alternates wall clock recordings independently of interval signals', () => {
    const prefs = { ...DEFAULT_WORKOUT_VOICE_PREFS, soundTheme: 'whistle' as const };
    expect(workoutHits('tick', .5, prefs, 6)[0][0]).toBe('tick');
    expect(workoutHits('tick', .5, prefs, 5)[0][0]).toBe('tock');
    expect(workoutHits('tick', .5, prefs, 0, true).map(hit => hit[1])).toEqual([0, 1, 2]);
    expect(workoutHits('tick', .5, { ...prefs, tickSound: 'stopwatch' })[0][0]).toBe('stopwatch');
    expect(workoutHits('start', 0, prefs)).toHaveLength(1);
    expect(workoutHits('rest', 0, prefs)).toHaveLength(2);
    expect(workoutHits('done', 0, prefs)).toHaveLength(3);
    expect(workoutHits('count', 1, prefs)[0][0]).toBe('beep');
  });

  it.each([['voice', 'Voz'], ['beeps', 'Tonos'], ['muted', 'Silencio']] as const)(
    'labels the session trigger for %s', (mode, label) => {
      const html = renderToStaticMarkup(<WorkoutVoicePopover
        prefs={{ ...DEFAULT_WORKOUT_VOICE_PREFS, mode }} engineLabel="Voz del sistema" onUpdate={() => {}} />);
      expect(html).toContain('Voz y sonidos: ' + label);
    },
  );

  it('filters non-catalog input and prepares only the three numbers in focus mode', async () => {
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { text: string };
      sent.push(body.text);
      return new Response(new Uint8Array(128).fill(3));
    });
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: { ...DEFAULT_VOICE_SETTINGS, provider: 'fish', fishApiKey: 'test' }, workerBase: '',
    });
    const lines = workoutCueList({ ...DEFAULT_WORKOUT_VOICE_PREFS, minimal: true });
    rt.prefetch([...lines, 'Remo. Instrucciones privadas.']);
    await rt.speak('Remo. Instrucciones privadas.');
    await vi.waitFor(() => expect(sent).toEqual(['Tres', 'Dos', 'Uno']));
    expect((await getVoiceAudioCacheStats()).count).toBe(3);
    await clearVoiceAudioCache();
    expect((await getVoiceAudioCacheStats()).count).toBe(0);
    rt.dispose();
  });
});
