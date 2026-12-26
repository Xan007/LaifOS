import { useEffect, useRef, useState } from 'react';
import { displayLine, type EntityProfile, type PetWorld, type RuntimeEngine } from '@laifos/entities';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Controls';
import { useVaultAi, formatAiError } from '../vault/useVaultAi';
import { useVault } from '../vault/VaultContext';
import { X } from 'lucide-react';
import { commands, parseCommand, suggestions } from './talk';
type Props = {
  profile: EntityProfile;
  engine?: RuntimeEngine;
  world?: PetWorld;
  remote?:(command:(typeof commands)[number])=>void;
  close: () => void;
  saveLines: (lines: string[]) => Promise<boolean>;
};
type Turn = { role: 'user' | 'assistant'; content: string };
export function PetTalk({ profile, engine, world, remote, close, saveLines }: Props) {
  const { hasConfiguredModel, runChat } = useVaultAi();
  const { settings } = useVault();
  const [message, write] = useState(''),
    [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [history, remember] = useState<Turn[]>([]);
  const [options, offer] = useState<string[]>([]);
  const [review, show] = useState<'chat' | 'ideas'>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const lines = profile.dialogues.find(d=>d.trigger==='ambient')?.lines??[];
  const seeds = [
    ...lines,
    ...profile.dialogues
      .filter((d) => d.trigger !== 'ambient')
      .flatMap((d) => d.lines)
      .slice(0, 3),
  ];
  const intro =
    'Eres ' +
    profile.name +
    ', una mascota dibujada que vive en LaifOS. Habla en español, con humor suave y sin consejos ni emojis. Imita el tono de los ejemplos. No afirmes haber hecho acciones.';
  const fullAuto = settings.assistant?.agentPolicy === 'full_auto';
  const systemPromptFor = (mode: 'chat' | 'ideas') =>
    intro +
    (mode === 'ideas'
      ? ' Crea tres frases espontáneas diferentes de hasta 90 caracteres, una por línea, sin viñetas.'
      : ' Contesta en una frase de hasta 120 caracteres.');
  const systemPrompt = systemPromptFor(review ?? 'chat');
  const examples = 'Ejemplos de voz\n' + seeds.join('\n');
  const buildMessages = (mode: 'chat' | 'ideas'): Turn[] =>
    mode === 'ideas'
      ? [{ role: 'user', content: examples }]
      : [
          { role: 'user', content: examples },
          ...history.slice(-4),
          { role: 'user', content: message.trim() },
        ];
  const messages: Turn[] = buildMessages(review ?? 'chat');
  function act(command: (typeof commands)[number]) {
    report('');
    if(!engine||!world){remote?.(command);close();return}
    engine.activity();
    engine.sleeping = false;
    if (command === 'Juega' || command === 'Pelea') {
      if (!world.invite(engine, command === 'Pelea')) {
        report('Acerca otra entidad despierta a la misma superficie y vuelve a probar.');
        return;
      }
    } else if (command === 'Salta') engine.jump();
    else if (command === 'Trepa') {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        report('Trepar está en pausa con el movimiento reducido.');
        return;
      }
      if (!engine.climb()) {
        report('Para trepar, elige Caminar libre.');
        return;
      }
    } else if (command === 'Duerme') engine.sleeping = true;
    else if (command === 'Saluda') engine.play('wave');
    else if (command === 'Siéntate') engine.play('sit');
    else engine.pet();
    close();
  }
  async function send(explicitMode?: 'chat' | 'ideas') {
    const mode = explicitMode ?? review;
    if (busy || !mode || !hasConfiguredModel) return;
    const turnMessages = buildMessages(mode);
    const request = new AbortController();
    controller.current = request;
    wait(true);
    report('');
    try {
      const response = await runChat({
        systemPrompt: systemPromptFor(mode),
        messages: turnMessages,
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      const reply = response.content.trim().split(/\r?\n/).map(displayLine).join('\n').trim();
      if (!reply) throw Error();
      if (mode === 'ideas') {
        const ideas = suggestions(reply, lines);
        if (!ideas.length) {
          report('No salieron frases nuevas. Prueba otra vez.');
          return;
        }
        offer(ideas);
      } else {
        const answer = Array.from(reply).slice(0, 120).join('');
        remember([...history, turnMessages.at(-1)!, { role: 'assistant', content: answer }].slice(-6) as Turn[]);
        engine?.speak(answer);
        write('');
      }
      show(undefined);
    } catch (err) {
      if (!request.signal.aborted) report(formatAiError(err));
    } finally {
      if (!request.signal.aborted) wait(false);
    }
  }
  async function save(value: string) {
    wait(true);
    if (await saveLines([...lines, value])) close();
    else {
      wait(false);
      report('No pude guardar la frase. Inténtalo otra vez.');
    }
  }
  const local = parseCommand(message);
  const phrase = message.trim();
  const canLearn =
    phrase.length > 0 && phrase.length <= 120 && lines.length < 12 && !lines.includes(phrase) && !local;
  return (
    <Modal open onClose={close} label={'Hablar con ' + profile.name} compact>
      <div className="pet-talk">
        <div className="flex items-center justify-between">
          <strong>{profile.name}</strong>
          <Button variant="close" aria-label="Cerrar" onClick={close}>
            <X size={18} />
          </Button>
        </div>
        {review ? (
          <>
            <p>Esto se enviará a los modelos configurados en Ajustes, incluidos los de respaldo.</p>
            <p>
              {settings.aiFallbackChain
                .filter((m) => m.enabled && m.model.trim())
                .map((m) => m.provider + ' / ' + m.model)
                .join(', ')}
            </p>
            <div className="pet-context">
              <p>{systemPrompt}</p>
              {messages.map((turn, i) => (
                <p key={i}>
                  <b>{turn.role === 'user' ? 'Tú' : 'Entidad'}</b>
                  {'\n'}
                  {turn.content}
                </p>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                variant="quiet"
                onClick={() => {
                  controller.current?.abort();
                  wait(false);
                  show(undefined);
                  report('');
                }}
              >
                Cancelar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void send()}>
                {busy ? 'Esperando…' : 'Confirmar y enviar'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {commands.map((c) => (
                <Button variant="quiet" key={c} onClick={() => act(c)}>
                  {c}
                </Button>
              ))}
            </div>
            {history.map((turn, i) => (
              <p key={i}>
                <b>{turn.role === 'user' ? 'Tú' : profile.name}</b> {turn.content}
              </p>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (local) act(local);
                else if (message.trim() && hasConfiguredModel) {
                  if (fullAuto) void send('chat');
                  else show('chat');
                }
              }}
            >
              <input
                maxLength={500}
                aria-label="Mensaje"
                placeholder="Escribe una orden o un mensaje"
                value={message}
                onChange={(e) => {
                  write(e.target.value);
                  report('');
                }}
              />
              <div className="flex flex-wrap gap-2 mt-3">
                {(local || hasConfiguredModel) && (
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || (!local && (!hasConfiguredModel || !message.trim()))}
                  >
                    {local ? 'Hacerlo' : fullAuto ? (busy ? 'Enviando…' : 'Enviar') : 'Revisar envío a IA'}
                  </Button>
                )}
                {canLearn && (
                  <Button variant="quiet" disabled={busy} onClick={() => save(phrase)}>
                    Guardar como frase
                  </Button>
                )}
                {hasConfiguredModel && (
                  <Button
                    variant="quiet"
                    disabled={lines.length >= 12}
                    onClick={() => {
                      report('');
                      if (fullAuto) void send('ideas');
                      else show('ideas');
                    }}
                  >
                    Crear frases con IA
                  </Button>
                )}
              </div>
            </form>
            {!hasConfiguredModel && (
              <p>
                Las órdenes funcionan sin conexión. Para conversar o inventar frases, configura un modelo en
                Ajustes.
              </p>
            )}
            {hasConfiguredModel && (
              <p>La charla se borra al cerrar. Solo se guardan las frases que elijas.</p>
            )}
            {lines.length >= 12 && <p>Puedes hacer espacio en Personalidad, en «De vez en cuando».</p>}
            {options.length > 0 && (
              <>
                <strong>Para decir de vez en cuando</strong>
                {options.map((line) => (
                  <div key={line} className="flex items-center gap-2 justify-between">
                    <span>{line}</span>
                    <Button variant="quiet" disabled={busy || lines.length >= 12} onClick={() => save(line)}>
                      Guardar
                    </Button>
                  </div>
                ))}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
