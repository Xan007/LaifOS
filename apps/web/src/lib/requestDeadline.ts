export async function withDeadline<T>(
  signal: AbortSignal, ms: number, task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const combined = AbortSignal.any([signal, controller.signal]);
  const timeout = setTimeout(() => controller.abort(new DOMException('Tiempo agotado', 'TimeoutError')), ms);
  let cancel = () => {};
  try {
    const aborted = new Promise<never>((_, reject) => {
      cancel = () => reject(combined.reason);
      combined.addEventListener('abort', cancel, {once: true});
    });
    return await Promise.race([task(combined), aborted]);
  } finally {
    clearTimeout(timeout);
    combined.removeEventListener('abort', cancel);
  }
}
