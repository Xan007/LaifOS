import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import type { useVaultChat } from '../vault/hooks/useVaultChat';

function shortModelName(model: string): string {
  const parts = model.split('/');
  return parts[parts.length - 1] || model;
}

export function TurnReview({ chat }: { chat: ReturnType<typeof useVaultChat> }) {
  const { prompt } = chat.agent;
  const attempt = chat.activeAttempt;
  const [elapsedSec, setElapsedSec] = useState(0);
  const [extendedCount, setExtendedCount] = useState(0);

  useEffect(() => {
    setExtendedCount(0);
    if (!attempt) {
      setElapsedSec(0);
      return;
    }
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - attempt.startedAt) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [attempt]);

  const showControls = Boolean(attempt && elapsedSec >= 10);

  return (
    <>
      {chat.generating && !prompt && (
        <div className="my-2 space-y-2" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="chat-typing" aria-label="Escribiendo">
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </div>
            {attempt && (
              <span className="text-[11px] text-[var(--ink-faint)] tabular-nums">
                {shortModelName(attempt.model)}
                {chat.reasoning ? ' pensando' : ''}
                {elapsedSec >= 5 ? ` (${elapsedSec} s)` : ''}
              </span>
            )}
          </div>
          {showControls && attempt && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
              <span>
                {extendedCount > 0
                  ? 'Esperando un poco más'
                  : 'Está tardando más de lo normal'}
              </span>
              <Button
                type="button"
                variant="quiet"
                onClick={() => {
                  attempt.extend(60_000);
                  setExtendedCount((c) => c + 1);
                }}
              >
                Seguir esperando
              </Button>
              {attempt.hasNext && (
                <Button type="button" variant="quiet" onClick={() => attempt.skip()}>
                  Probar siguiente
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      {prompt && (
        <section className="my-3 space-y-2 border-y border-[var(--line)] py-3 text-sm">
          <strong>{prompt.title}</strong>
          <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-all text-xs">{prompt.detail}</pre>
          <div className="flex gap-2">
            <Button type="button" variant="primary" onClick={() => prompt.answer(true)}>
              {prompt.accept}
            </Button>
            <Button type="button" variant="quiet" onClick={() => prompt.answer(false)}>
              Cancelar
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
