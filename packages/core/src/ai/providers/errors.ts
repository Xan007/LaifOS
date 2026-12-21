/**
 * Safely reads a short error description from a failed AI provider HTTP response.
 * Never includes credentials or overly long payloads.
 */
export async function readProviderError(response: Response): Promise<{
  unsupportedTools: boolean;
  detail: string;
}> {
  let text = '';
  try {
    text = await response.text();
  } catch {
    return { unsupportedTools: false, detail: '' };
  }

  // Provider bodies may echo credentials, user text or account identifiers.
  const detail =
    response.status === 402
      ? 'Saldo agotado.'
      : response.status === 429
        ? /tokens per minute|TPM/i.test(text)
          ? 'Límite de tokens por minuto.'
          : 'Cuota o límite de solicitudes alcanzado.'
        : response.status === 413
          ? 'La solicitud es demasiado grande.'
          : response.status === 400 && /tool|function.call|schema/i.test(text)
            ? 'El modelo rechazó las herramientas o su formato.'
            : '';
  return { unsupportedTools: /tool|function.call|schema/i.test(text), detail };
}
