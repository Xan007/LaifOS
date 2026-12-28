import { ChatConsent, recipients } from './chatConsent';
import { useState } from 'react';
import {
  AiRouterError,
  runAgentTurn,
  THOUGHT_RESCUE_INSTRUCTION,
  TurnUndo,
  userSettingsSchema,
  type AiChatRequest,
  type AiChatResponse,
  type LaifosAgentContext,
} from '@laifos/core';
import { formatAiError } from '../vault/useVaultAi';
import { useVault } from '../vault/VaultContext';
import { DEFAULT_KLIPY_API_KEY, DEFAULT_UNSPLASH_API_KEY } from '../../lib/mediaDefaults';
type Prompt = { accept: string; title: string; detail: string; answer: (ok: boolean) => void };
type Log = { actions: string[]; stack: TurnUndo };
export function useAgentTurn(ui: LaifosAgentContext['ui']) {
  const vault = useVault();
  const [consent] = useState(() => new ChatConsent());
  const [logs, setLogs] = useState<Record<string, Log>>({});
  const [prompt, ask] = useState<Prompt>();
  const [notice, tell] = useState('');
  async function undo(id: string) {
    try {
      await logs[id].stack.undo();
      tell('Cambios deshechos.');
      setLogs((old) => ({ ...old }));
    } catch {
      tell('No se pudo deshacer todo. Puede haber cambios posteriores.');
    }
  }
  async function execute(
    id: string,
    threadId: string,
    request: AiChatRequest,
    run: (r: AiChatRequest) => Promise<AiChatResponse>,
  ) {
    const repo = vault.getRepo();
    const signal = AbortSignal.any([repo.signal, request.signal!]);
    const stack = new TurnUndo();
    const actions: string[] = [];
    tell('');
    function review(title: string, detail: string, accept = 'Confirmar') {
      signal.throwIfAborted();
      return new Promise<boolean>((resolve) => {
        function cancel() {
          answer(false);
        }
        function answer(ok: boolean) {
          signal.removeEventListener('abort', cancel);
          ask(undefined);
          resolve(ok);
        }
        signal.addEventListener('abort', cancel, { once: true });
        ask({ title, detail, answer, accept });
      });
    }
    const savedSettings =
      (await repo.get('user_settings', userSettingsSchema, 'settings').catch(() => undefined)) ??
      vault.settings;
    const keys = [
      ...Object.values(savedSettings.apiKeys),
      DEFAULT_KLIPY_API_KEY,
      DEFAULT_UNSPLASH_API_KEY,
      ...Object.values(savedSettings.aiProviders).flatMap((p) => [p?.apiKey, ...(p?.apiKeys ?? [])]),
    ].filter((k): k is string => !!k?.trim());
    const guard = (value: unknown) => {
      const data = JSON.stringify(value);
      if (keys.some((k) => data.includes(k.trim()) || data.includes(encodeURIComponent(k.trim()))))
        throw Error();
    };
    const context: LaifosAgentContext = {
      repo,
      signal,
      ui: (name, a) => ui(name, { ...a, signal }),
      media: new Map(),
      remember: stack.remember,
      changed: vault.refreshData,
    };
    const trace = (line: string) => {
      actions.push(line);
      setLogs((old) => ({ ...old, [id]: { actions: [...actions], stack } }));
    };
    const history = request.messages.slice(0, -1);
    guard(request.messages);
    const policy = savedSettings.assistant?.agentPolicy ?? 'auto_safe';
    const fullAuto = policy === 'full_auto';
    const chain = recipients(savedSettings);
    const route = JSON.stringify(chain);
    const destinations = chain.map((e) => e.provider + ' / ' + e.model + (e.viaWorker ? ' vía Worker de LaifOS' : '')).join(', ');
    const reviewed = new Set<string>();
    if (
      !consent.covers(threadId, route, history) &&
      !(await review(
        'Compartir este hilo con ' + destinations,
        history
          .map((m) => (m.role === 'tool' ? '' : (m.role === 'user' ? 'Tú' : 'Asistente') + '\n' + m.content))
          .join('\n\n'),
        'Compartir hilo',
      ))
    )
      throw new DOMException('Cancelado', 'AbortError');
    const drawGuide =
      '\nSi falta una herramienta usa load_tools con la sección adecuada. Al dibujar entidades (256x256): usa estilo chibi/garabato mate y limpio, centrado en x=128, con pies/base cerca de y=226..236 (sin flotar). Prefiere shapes con kind="path" (curvas SVG C/Q/Z suaves), mirrorX:true para orejas/ojos/bigotes/patitas simétricas, opacity suave para rubor/sombras y strokeWidth 4..6. Para animaciones (walk, happy, sleep), copia idle[0] con manage_entity_animation operation="copy_from" y modifica solo el movimiento (cola, patas, parpadeo) para mantener consistencia.';
    const last = request.messages.at(-1);
    const prompt = last?.role === 'user' ? last.content : '';
    const guide =
      /plan|paso|cuadrito/i.test(prompt) && /dibuj|pint|trazo/i.test(prompt)
        ? ' En draw_plan_step_canvas usa el id del plan y stepId. El lienzo va de 0 a 100, centro (50,50), margen de 6. Usa circle con x,y,radius,fillColor y line con x,y,x2,y2,color,strokeWidth. Usa load_tools si falta una acción.'
        : /dibuj|entidad|mascota|fotograma|animaci/i.test(prompt)
          ? drawGuide
          : ' Si falta una acción, usa load_tools para habilitar su sección.';
    let usedFallback = false;
    let lastReply: AiChatResponse | undefined;
    const thoughtsGuide = ` ${THOUGHT_RESCUE_INSTRUCTION} Usa find_helpful_thought, list_thoughts, get_thought o update_thought (via load_tools sección "journal") para leer, categorizar o recomendar escritos del usuario.`;
    const result = await runAgentTurn(
      {
        ...request,
        systemPrompt: (request.systemPrompt ?? '') + guide + thoughtsGuide,
        jsonProtocol: savedSettings.assistant?.jsonProtocol,
      },
      {
        context,
        compact: true,
        policy,
        trace,
        run: (r) => {
          guard([r.messages, r.systemPrompt]);
          return run({
            ...r,
            signal,
            onToken: (delta) => {
              if (!signal.aborted) r.onToken?.(delta);
            },
          })
            .then((reply) => {
              if (!lastReply) consent.remember(threadId, route, request.messages);
              lastReply = reply;
              usedFallback ||= reply.fallbackUsed;
              return reply;
            })
            .catch((error: unknown) => {
              if (signal.aborted || !lastReply || !actions.length || !(error instanceof AiRouterError))
                throw error;
              const content =
                'El turno se interrumpió. Revisa las acciones anteriores antes de repetir el pedido. ' +
                formatAiError(error);
              return { ...lastReply, toolCalls: undefined, content };
            });
        },
        confirm: (d) => (fullAuto ? Promise.resolve(true) : review('Revisar cambio', d)),
        share: async (d, service) => {
          guard(d);
          if (fullAuto) return true;
          const target = service ?? destinations;
          const key = JSON.stringify([target, d]);
          if (reviewed.has(key)) return true;
          const approved = await review('Compartir con ' + target, d, 'Compartir');
          if (approved) reviewed.add(key);
          return approved;
        },
      },
    );
    consent.remember(threadId, route, request.messages, result.content);
    return { ...result, fallbackUsed: usedFallback, actions };
  }
  return { logs, prompt, undo, notice, execute, forget: (threadId: string) => consent.forget(threadId) };
}
