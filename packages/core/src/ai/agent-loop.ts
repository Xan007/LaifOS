import { confirmationTarget } from './tools/confirmation.ts';
import type { AiChatRequest, AiChatResponse } from './types.ts';
import type { AgentPolicy, AiToolDefinition, LaifosAgentContext, Undo } from './tools/types.ts';
import { LaifOSActionRegistry } from './tools/index.ts';
import { AgentActionError } from './tools/types.ts';
export class TurnUndo {
  private stack: Undo[] = [];
  private busy = false;
  get available() {
    return this.stack.length > 0;
  }
  remember = (action: Undo) => {
    this.stack.push(action);
  };
  async undo() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.stack.length) {
        await this.stack.at(-1)!();
        this.stack.pop();
      }
    } finally {
      this.busy = false;
    }
  }
}
import { selectToolsForTurn, loadTools } from './tools/selection.ts';
export async function runAgentTurn(
  request: AiChatRequest,
  options: {
    run: (request: AiChatRequest) => Promise<AiChatResponse>;
    context: LaifosAgentContext;
    policy?: AgentPolicy;
    maxSteps?: number;
    compact?: boolean;
    tools?: AiToolDefinition[];
    confirm: (detail: string) => Promise<boolean>;
    share: (detail: string, service?: string) => Promise<boolean>;
    trace: (detail: string) => void;
  },
) {
  const { context: c, policy = 'auto_safe', tools = LaifOSActionRegistry } = options;
  const usingDefaultRegistry = !options.tools;
  const messages = [...request.messages];
  const signal = AbortSignal.any([c.signal, c.repo.signal, ...(request.signal ? [request.signal] : [])]);
  let left = Number.isFinite(options.maxSteps) ? Math.min(32, Math.max(1, Math.floor(options.maxSteps!))) : 12;
  let compactMode = options.compact ?? false;
  const readCache = new Map<string, unknown>();
  while (true) {
    signal.throwIfAborted();
    const activeTools = usingDefaultRegistry && compactMode ? selectToolsForTurn(tools, messages) : tools;
    const specs = activeTools.map(({ name, description, jsonSchema }) => ({ name, description, jsonSchema }));
    let reply: AiChatResponse;
    try {
      reply = await options.run({
        ...request,
        signal,
        messages: [...messages],
        tools: specs,
        toolChoice: 'auto',
      });
    } catch (error) {
      // Retry with fewer schemas only for a size rejection, never for exhausted quota.
      if (
        usingDefaultRegistry &&
        !compactMode &&
        error instanceof Error &&
        /413|request too large/i.test(error.message)
      ) {
        compactMode = true;
        continue;
      }
      throw error;
    }
    signal.throwIfAborted();
    if (!reply.toolCalls?.length) return reply;
    if (reply.toolCalls.length > left) throw new Error('Se alcanzó el límite de acciones en este turno.');
    left -= reply.toolCalls.length;
    messages.push({ role: 'assistant', content: reply.content, toolCalls: reply.toolCalls });
    for (const call of reply.toolCalls) {
      signal.throwIfAborted();
      const t = activeTools.find((t) => t.name === call.name);
      const parsed = t?.inputSchema.safeParse(call.input);
      let result: unknown = compactMode
          ? 'Usa load_tools para habilitar esta sección.'
          : 'Acción o parámetros no válidos',
        isError = true;
      if (parsed && !parsed.success) {
        const paths = parsed.error.issues
          .slice(0, 5)
          .map(
            (issue: { path: (string | number)[]; code: string }) =>
              issue.path.join('.') + ' (' + issue.code + ')',
          );
        result = 'Corrige estos parámetros de ' + call.name + ': ' + paths.join(', ');
        options.trace('Parámetros no válidos para ' + t?.description.split(/\. |: /)[0]);
      }
      if (t && parsed?.success) {
        const readKey =
          t !== loadTools && t.risk === 'read' ? call.name + ':' + JSON.stringify(parsed.data) : null;
        if (readKey && readCache.has(readKey)) {
          messages.push({
            role: 'tool',
            toolCallId: call.id,
            name: call.name,
            result: {
              cached: true,
              note: 'Ya consultaste exactamente esto en este turno. No vuelvas a leerlo; prioriza y responde al último mensaje del usuario.',
              data: readCache.get(readKey),
            },
            isError: false,
          });
          continue;
        }
        const detail = t.description + '\n' + JSON.stringify(parsed.data, null, 2);
        if (
          t.name === 'search_media' &&
          !(await options.share(parsed.data.query, parsed.data.source === 'klipy' ? 'Klipy' : 'Unsplash'))
        )
          throw new DOMException('Cancelado', 'AbortError');
        const destructive =
          t.risk === 'destructive' ||
          ['delete', 'delete_state', 'remove', 'clear', 'set'].includes(parsed.data.operation) ||
          (t.name === 'update_entity_profile' && parsed.data.dialogues !== undefined) ||
          parsed.data.autoLockMinutes !== undefined ||
          parsed.data.clear === true ||
          parsed.data.agentPolicy !== undefined ||
          parsed.data.aiFallbackChain !== undefined;
        if (
          policy !== 'full_auto' &&
          (destructive || (policy === 'confirm_writes' && t.risk === 'write')) &&
          !(await options.confirm(
            [await confirmationTarget(c, t.name, parsed.data), detail].filter(Boolean).join('\n'),
          ))
        )
          throw new DOMException('Cancelado', 'AbortError');
        signal.throwIfAborted();
        try {
          const { data } = await t.execute(parsed.data, { ...c, signal });

          const label =
            parsed.data.title ??
            parsed.data.text ??
            parsed.data.name ??
            parsed.data.view ??
            (parsed.data.theme === 'dark' ? 'oscuro' : parsed.data.theme === 'light' ? 'claro' : undefined) ??
            '';
          const summary = (
            t.name === 'control_live_entity'
              ? 'Animó la entidad'
              : t.name === 'draw_entity_frame'
                ? 'Dibujó un fotograma'
                : t.description
          )
            .split(/ con |\. | desde | o agregar|: | \(/)[0]
            .replace(
              /^(Crear|Consultar|Editar|Eliminar|Dibujar|Registrar|Cambiar|Reiniciar|Abrir|Leer)\b/,
              (verb) =>
                ({
                  Crear: 'Creó',
                  Consultar: 'Consultó',
                  Editar: 'Editó',
                  Eliminar: 'Eliminó',
                  Dibujar: 'Dibujó',
                  Registrar: 'Registró',
                  Cambiar: 'Cambió',
                  Reiniciar: 'Reinició',
                  Abrir: 'Abrió',
                  Leer: 'Leyó',
                })[verb] ?? verb,
            );
          if (t !== loadTools) options.trace(summary + (label ? ' «' + String(label).slice(0, 90) + '»' : ''));
          signal.throwIfAborted();
          if (t !== loadTools && t.risk === 'read' && !(await options.share(JSON.stringify(data, null, 2))))
            throw new DOMException('Cancelado', 'AbortError');
          if (readKey) readCache.set(readKey, data ?? { ok: true });
          else if (t !== loadTools) readCache.clear();
          result = data ?? { ok: true };
          isError = false;
        } catch (e) {
          signal.throwIfAborted();
          if (e instanceof Error && e.name === 'AbortError') throw e;
          const detail = e instanceof AgentActionError ? e.message : '';
          result = detail
            ? `No se pudo completar la acción: ${detail}`
            : 'No se pudo completar la acción. Comprueba identificadores y valores.';
          options.trace(
            ('Falló — ' + t.description.split(/: |\. /)[0] + (detail ? ` (${detail})` : '')).slice(0, 300),
          );
        }
      }
      messages.push({
        role: 'tool',
        toolCallId: call.id,
        name: call.name,
        result,
        isError,
      });
    }
  }
}
