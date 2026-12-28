import { AiRouterError } from '@laifos/core';

const REASON_LABELS: Record<string, string> = {
  rate_limit: 'límite de uso',
  server_error: 'error del servidor',
  timeout: 'tiempo agotado',
  skipped: 'omitido',
  network: 'error de red',
  auth: 'llave inválida o sin permiso',
  invalid_request: 'petición rechazada',
  empty_response: 'respuesta vacía',
  aborted: 'cancelado',
};

export function formatAiError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'El proveedor tardó demasiado. Puedes volver a intentarlo.';
  if (error instanceof AiRouterError) {
    if (error.code === 'NO_MODELS_CONFIGURED') {
      return 'No hay ningún modelo de IA activo con llave válida. Configúralo en Ajustes.';
    }
    const details = error.attempts
      .filter((a) => !a.ok)
      .map((a) => {
        const why = a.message === 'Formato de respuesta no válido.' ? 'respuesta incompleta' : (a.reason && REASON_LABELS[a.reason]) || a.reason || 'error';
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
