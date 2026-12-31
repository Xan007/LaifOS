import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useContext, useEffect, useRef, useState } from 'react';
import { MORNING_VOICE_ID, morningPrompt, morningStartDaySchema, seedMorningDay } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { routeNames } from '../chat/chatConsent';
import { local, shift } from '../schedule/calendar';
import { useToday } from '../schedule/useToday';
import { MorningContext } from '../today/hooks/useMorning';
import { greetingPrompt, greetingRoute, greetingStyle, parseGreetings, readMorningContext } from '../today/morningGreetings';
import { useVault } from '../vault/VaultContext';
import { useVaultAi } from '../vault/useVaultAi';
import { PreferenceSwitch } from './PreferenceSwitch';

export function MorningVoiceSettings() {
  const morning = useContext(MorningContext);
  const { settings, getRepo, refreshData } = useVault();
  const { hasConfiguredModel, runChat } = useVaultAi();
  const today = useToday();
  const start = shift(today, 1);
  const [context, setContext] = useState('');
  const [lines, setLines] = useState<string[]>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [approved, approve] = useState('');
  const request = useRef<AbortController | null>(null);
  const route = greetingRoute(settings.voice);
  const prompt = greetingPrompt(start, context);
  const voice = morning?.voice;
  const week = morning?.week;
  const expires = week && shift(week.start, 6);
  const dates = Array.from({ length: 7 }, (_, i) => shift(start, i));
  const weekday = (date: string) => local(date).toLocaleDateString('es', { weekday: 'short', day: 'numeric' });
  useEffect(() => () => request.current?.abort(), []);

  async function run(job: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setNotice('');
    try {
      await job(controller.signal);
    } catch {
      if (!controller.signal.aborted) setNotice('No se pudo completar. Inténtalo otra vez.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function previewJournal() {
    void run(async signal => {
      const excerpt = await readMorningContext(getRepo(), today);
      if (signal.aborted) return;
      if (excerpt) setContext(excerpt);
      else setNotice('No hay entradas disponibles de hoy o ayer. Puedes escribir algo tú.');
    });
  }

  function generate() {
    void run(async signal => {
      const response = await runChat({ messages: [{ role: 'user', content: prompt }], maxTokens: 600, signal });
      if (signal.aborted) return;
      const result = parseGreetings(response.content, start);
      if (!result) return setNotice('No llegaron siete frases breves y distintas. Prueba otra vez.');
      setLines(result);
      setContext('');
      approve('');
    });
  }

  function save() {
    if (!lines || lines.some(line => !line.trim())) return;
    void run(async signal => {
      const now = new Date().toISOString();
      const record = {
        ...seedMorningDay(start, [], now), id: MORNING_VOICE_ID, steps: [],
        voiceWeek: { start, lines, approvedRoute: approved && approved === route ? route : undefined },
      };
      await getRepo().put('morning_start', morningStartDaySchema, record, { updatedAt: now });
      await refreshData('morning_start');
      if (!signal.aborted) {
        setLines(undefined);
        approve('');
        setNotice('Listo. Mañana escucharás el primero.');
      }
    });
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="max-w-lg text-xs text-[var(--ink-soft)]">
        Un saludo al entrar en Hoy, incluso si cambias de sección. La voz local también puede leer una nota de Gemini en voz alta.
      </p>
      {voice?.text && <Button variant="quiet" onClick={() => voice.playing ? voice.stop() : void voice.play()}>
        {voice.playing ? 'Silenciar' : 'Probar saludo'}
      </Button>}
      {voice?.unavailable && <p role="status">Revisa que tengas una voz local en español en este dispositivo.</p>}
      <details>
        <summary className="cursor-pointer py-3">
          {expires && expires >= today ? 'Saludos hasta el ' + weekday(expires) : 'Preparar siete mañanas'}
        </summary>
        <fieldset className="grid gap-3" disabled={busy}>
          {lines ? <>
            <p>Desde mañana. Puedes cambiar cualquier frase antes de guardar.</p>
            {lines.map((line, i) => <label key={dates[i]} className="flex items-center gap-3 border-b border-[var(--line)] py-2">
              <span className="w-14 shrink-0 text-xs text-[var(--ink-soft)]">{weekday(dates[i])}</span>
              <textarea rows={2} maxLength={115} value={line} className="min-w-0 flex-1 resize-none rounded-lg p-1"
                onChange={e => setLines(lines.map((v, j) => i === j ? e.target.value : v))} />
            </label>)}
            {route && <>
              <PreferenceSwitch label="Usar mi voz configurada" on={approved === route}
                toggle={() => approve(approved === route ? '' : route)} />
              {approved === route && <ProviderInfo route={route} voice />}
              {approved === route && <p className="text-xs whitespace-pre-wrap wrap-anywhere text-[var(--ink-soft)]">
                Al reproducir se enviarán cada frase y esta indicación. {greetingStyle}
              </p>}
            </>}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={lines.some(line => !line.trim())} onClick={save}>
                {approved && approved === route ? 'Guardar y autorizar voz' : 'Guardar con voz local'}
              </Button>
              <Button variant="quiet" onClick={() => { setLines(undefined); approve(''); }}>Cancelar</Button>
            </div>
          </> : <>
            {week && expires && expires >= today && <p className="text-xs text-[var(--ink-soft)]">
              Guardar otra semana reemplazará los saludos pendientes.
            </p>}
            {hasConfiguredModel ? <>
              <Button variant="quiet" className="justify-self-start" onClick={previewJournal}>Traer ánimo y diario de hoy y ayer</Button>
              <textarea rows={3} maxLength={560} value={context} onChange={e => setContext(e.target.value)}
                className="rounded-xl bg-[var(--bg-inset)] p-3" aria-label="Contexto opcional para los saludos"
                placeholder="Opcional. ¿Cómo estuvo tu día?" />
              <ProviderInfo route={routeNames(settings)} />
              <p className="text-xs whitespace-pre-wrap wrap-anywhere">{prompt}</p>
              <Button variant="primary" className="justify-self-start" onClick={generate}>Confirmar y generar</Button>
            </> : <p className="text-xs">Para personalizarlos con IA, conecta un modelo en Integraciones.</p>}
            <Button variant="quiet" className="justify-self-start" onClick={() => {
              setLines(dates.map(d => morningPrompt(d).text));
              setContext('');
              setNotice('');
            }}>Usar frases locales</Button>
          </>}
        </fieldset>
        <p role="status" className="text-xs text-[var(--ink-soft)]">{busy ? 'Un momento…' : notice}</p>
      </details>
    </div>
  );
}
