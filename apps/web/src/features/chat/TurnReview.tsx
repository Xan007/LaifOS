import { Button } from '../../components/ui/Controls';
import type { useVaultChat } from '../vault/hooks/useVaultChat';
export function TurnReview({ chat }: { chat: ReturnType<typeof useVaultChat> }) {
  const { prompt } = chat.agent;
  return (
    <>
      {chat.generating && !prompt && (
        <div className="chat-typing" role="status" aria-label="Escribiendo">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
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
