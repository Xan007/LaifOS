import { useCallback, useMemo } from 'react';
import {
  AiRouterError,
  resolveAiProviders,
  runWithFallback,
  type AiChatRequest,
  type AiChatResponse,
} from '@laifos/core';
import { recipients } from '../chat/chatConsent';
import { useVault } from './VaultContext';

export function useVaultAi() {
  const { settings, sync } = useVault();

  const providers = useMemo(() => resolveAiProviders(settings), [settings]);

  const hasConfiguredModel = useMemo(() => recipients(settings).length > 0, [settings]);

  const unavailable = useMemo(() => new WeakMap<AbortSignal, Set<string>>(), []);
  const runChat = useCallback(
    async (request: AiChatRequest): Promise<AiChatResponse> => {
      const skip = request.signal ? (unavailable.get(request.signal) ?? new Set<string>()) : new Set<string>();
      const result = await runWithFallback(
        { ...request, signal: request.signal ? AbortSignal.any([request.signal, sync.signal]) : sync.signal },
        {
          chain: settings.aiFallbackChain.filter((e) => !skip.has(e.provider + '|' + e.model.trim())),
          providers,
        },
      );
      if (request.signal) {
        for (const attempt of result.attempts)
          if (!attempt.ok) skip.add(attempt.provider + '|' + attempt.model);
        unavailable.set(request.signal, skip);
      }
      return result;
    },
    [providers, settings.aiFallbackChain, sync.signal, unavailable],
  );

  return { hasConfiguredModel, runChat };
}

const REASON_LABELS: Record<string, string> = {
  rate_limit: 'límite de uso',
  server_error: 'error del servidor',
  timeout: 'tiempo agotado',
  network: 'error de red',
  auth: 'llave inválida o sin permiso',
  invalid_request: 'petición rechazada',
  empty_response: 'respuesta vacía',
  aborted: 'cancelado',
};

export function formatAiError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'El proveedor tardó más de 30 segundos.';
  if (error instanceof AiRouterError) {
    if (error.code === 'NO_MODELS_CONFIGURED') {
      return 'No hay ningún modelo de IA activo con llave válida. Configúralo en Ajustes.';
    }
    const details = error.attempts
      .filter((a) => !a.ok)
      .map((a) => {
        const why = (a.reason && REASON_LABELS[a.reason]) || a.reason || 'error';
        const status = a.status ? ` [${a.status}]` : '';
        const reason =
          a.status === 402
            ? 'saldo agotado'
            : a.status === 413
              ? 'solicitud demasiado grande'
              : a.status === 429 && a.message?.includes('tokens por minuto')
                ? 'límite de tokens por minuto'
                : why;
        return `${a.provider}/${a.model} — ${reason}${status}`;
      });
    if (details.length > 0) {
      return `No se pudo continuar. ${details.join(' / ')}`;
    }
    return 'Ningún modelo respondió. Revisa tus llaves o límites de uso en Ajustes.';
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return 'Respuesta cancelada.';
  }
  if (error instanceof Error && /límite de acciones/i.test(error.message)) {
    return 'Se alcanzó el límite de acciones en este turno. Puedes pedirle que continúe desde aquí.';
  }
  return 'No se pudo completar la consulta de IA.';
}
