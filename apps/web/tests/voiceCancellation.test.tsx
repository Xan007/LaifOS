// @vitest-environment jsdom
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
