import { useEffect, useState } from 'react';
import { Choice } from '../../components/ui/Choice';
import { localSpanishVoices } from '../../lib/voice-engine/providers';

export function LocalVoiceChoice({ value, change }: {
  value?: string;
  change: (uri?: string) => void;
}) {
  const [voices, setVoices] = useState(localSpanishVoices);
  useEffect(() => {
    const update = () => setVoices(localSpanishVoices());
    window.speechSynthesis?.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update);
  }, []);
  if (!voices.length) {
    return <span className="flex-1 text-xs text-[var(--ink-soft)]">Instala una voz en español en el dispositivo para oír los ejercicios.</span>;
  }
  const available = new Map(voices.map(voice => [voice.voiceURI, voice]));
  return (
    <div className="min-w-0 flex-1 text-sm">
      <Choice<string> label="Voz local en español" value={value && available.has(value) ? value : ''}
        items={[{ value: '', label: 'Español automático' }, ...Array.from(available, ([uri, voice]) => ({
          value: uri, label: voice.name + ' (' + voice.lang + ')',
        }))]}
        change={uri => change(uri || undefined)} />
      {value && !available.has(value) && <p className="text-xs">La voz guardada no está instalada aquí.</p>}
    </div>
  );
}
