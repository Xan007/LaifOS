// @vitest-environment jsdom
import { createTimerState, defaultPresetForMode, resolveTimerSnapshot } from '@laifos/core';
import { useTimerCues } from '../src/features/training/hooks/useTimerCues';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS, DEFAULT_VOICE_SETTINGS, WORKOUT_CUES, type VoiceSettings } from '@laifos/core';
import { VoicePage } from '../src/features/settings/VoicePage';
import { VaultVoiceContext } from '../src/features/vault/VaultVoiceContext';
import { useWorkoutVoiceCoach } from '../src/features/training/hooks/useWorkoutVoiceCoach';

const cancel = vi.fn();
const speak = vi.fn((utterance: SpeechSynthesisUtterance) => utterance.onstart?.(new Event('start') as SpeechSynthesisEvent));
let root: Root;
beforeEach(()=>{
  localStorage.clear();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('speechSynthesis',{cancel,speak,getVoices:()=>[{localService:true,lang:'es-CO'}],
    addEventListener:vi.fn(),removeEventListener:vi.fn()});
  vi.stubGlobal('SpeechSynthesisUtterance',class { constructor(readonly text:string){} });
  vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async()=>{
  await act(async()=>root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function Live() {
  const coach = useWorkoutVoiceCoach();
  return <>
    <button onClick={coach.preview}>{coach.previewing?'Detener':'Probar voz'}</button>
    <button onClick={()=>coach.updatePrefs({mode:'muted'})}>Silencio</button>
  </>;
}

async function click(name:string) {
  const button = Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.startsWith(name));
  if (!button) throw new Error('Missing button '+name);
  await act(async()=>button.click());
}

for (const mode of ['settings','live']) {
  it.each(['mute','provider','voice','leave'])('V1 interrupts '+mode+' on %s',async action=>{
    const voice:VoiceSettings={...DEFAULT_VOICE_SETTINGS,provider:'device',providerOrder:['device']};
    async function render(next:VoiceSettings) {
      await act(async()=>root.render(mode==='settings'?
        <VoicePage settings={{...DEFAULT_USER_SETTINGS,voice:next}} onSave={vi.fn()}
          onDirtyChange={vi.fn()} onIntegrations={vi.fn()}/> :
        <VaultVoiceContext.Provider value={{voiceSettings:next}}><Live/></VaultVoiceContext.Provider>));
    }
    await render(voice);
    await click('Probar voz');
    expect(speak).toHaveBeenCalledOnce();
    expect(document.body.textContent).toContain('Detener');
    cancel.mockClear();
    if (action==='mute') await click('Silencio');
    else if (action==='provider') await render({...voice,provider:'fish',providerOrder:['fish']});
    else if (action==='voice') await render({...voice,deviceVoiceUri:'different'});
    else await act(async()=>root.render(null));
    expect(cancel).toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Detener');
    expect(speak).toHaveBeenCalledOnce();
  });
}

it('uses a short start cue',()=>expect(WORKOUT_CUES.start).toBe('Empieza.'));

it.each(['5', '3', 'off'])('speaks the configured countdown %s once per second without waiting on live requests', async countdown => {
  const fetch = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal('fetch', fetch);
  localStorage.setItem('laifos.training.voice-prefs.v1', JSON.stringify({
    mode: 'voice', countdown, countdownBeeps: false, transitions: false,
  }));
  const timer = createTimerState({ ...defaultPresetForMode('intervals'), prepSeconds: 5 }, 0);
  function Clock({ now }: { now: number }) {
    const coach = useWorkoutVoiceCoach();
    useTimerCues(timer, resolveTimerSnapshot(timer, now).snapshot, coach);
    return null;
  }
  const voice: VoiceSettings = { ...DEFAULT_VOICE_SETTINGS, provider: 'gemini', providerOrder: ['gemini', 'device'] };
  for (let now = 0; now < 5000; now += 500) {
    await act(async () => root.render(
      <VaultVoiceContext.Provider value={{ voiceSettings: voice, geminiApiKey: 'test' }}>
        <Clock now={now} />
      </VaultVoiceContext.Provider>
    ));
  }
  expect(speak.mock.calls.map(([utterance]) => utterance.text)).toEqual(
    countdown === 'off' ? [] : ['Cinco', 'Cuatro', 'Tres', 'Dos', 'Uno'].slice(-Number(countdown)),
  );
  // Critical countdown cues play locally without waiting on network; background prefetch may run concurrently.
  expect(fetch.mock.calls.every(([, init]) => (init as RequestInit | undefined)?.signal instanceof AbortSignal)).toBe(true);
});

it('finishes the closing announcement after the timer unmounts', async () => {
  localStorage.setItem('laifos.training.voice-prefs.v1', JSON.stringify({ countdownBeeps: false }));
  function Closing() {
    const coach = useWorkoutVoiceCoach();
    return <button onClick={() => { coach.announceSessionDone(); root.render(null); }}>Cerrar</button>;
  }
  await act(async () => root.render(<Closing />));
  await click('Cerrar');
  expect(speak.mock.calls.at(-1)?.[0].text).toBe(WORKOUT_CUES.done);
});
