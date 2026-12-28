import { Lock, X } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';
import { useOnlineStatus } from '../vault/useOnlineStatus';
import type { useVaultJournal } from '../vault/hooks/useVaultJournal';

export function VaultNotices({
  journalState,
  openJournal,
}: {
  journalState: Pick<ReturnType<typeof useVaultJournal>, 'offlineBanner' | 'dismissOfflineBanner'>;
  openJournal: () => void;
}) {
  const vault = useVault();
  const isOnline = useOnlineStatus();
  return (
    <>
      {' '}
      {vault.sealedSummary && (
        <aside
          role="status"
          className="mx-auto mt-4 flex w-full max-w-2xl items-center justify-between gap-4 border-b border-[var(--line)] pb-3 text-xs text-[var(--ink-soft)]"
        >
          <span className="inline-flex items-center gap-2 text-[var(--ink)]">
            <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            {sealedMessage(vault.sealedSummary)}
          </span>
          <IconButton
            type="button"
            aria-label="Cerrar resumen de sobres sellados"
            variant="compact"
            onClick={vault.dismissSealedSummary}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </aside>
      )}
      {!isOnline && (
        <aside
          role="status"
          className="mx-auto mt-3 flex w-full max-w-2xl items-center justify-between gap-2 text-[11px] text-[var(--ink-faint)]"
        >
          <span>Sin conexión. Todo lo local sigue funcionando; IA, Unsplash y Klipy esperan red.</span>
        </aside>
      )}
      {journalState.offlineBanner && (
        <aside
          role="status"
          className="mx-auto mt-4 flex w-full max-w-2xl items-center justify-between gap-4 border-b border-[var(--line)] pb-3 text-xs text-[var(--ink-soft)]"
        >
          <span className="inline-flex items-center gap-2 text-[var(--ink)]">
            <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            {journalState.offlineBanner}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                journalState.dismissOfflineBanner();
                openJournal();
              }}
              className="cursor-pointer text-[var(--accent)] hover:underline"
            >
              Ver en Diario
            </button>
            <IconButton
              type="button"
              aria-label="Cerrar aviso"
              variant="compact"
              onClick={journalState.dismissOfflineBanner}
            >
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </aside>
      )}
    </>
  );
}

export function sealedMessage({ journalEntries, todos, habitNotes }: {
  journalEntries: number; todos: number; habitNotes: number;
}) {
  const parts = [
    journalEntries && `${journalEntries} ${journalEntries === 1 ? 'entrada' : 'entradas'} de Diario`,
    todos && `${todos} ${todos === 1 ? 'pendiente' : 'pendientes'}`,
    habitNotes && `${habitNotes} ${habitNotes === 1 ? 'nota rápida' : 'notas rápidas'}`,
  ].filter(Boolean);
  return `Se ${journalEntries + todos + habitNotes === 1 ? 'añadió' : 'añadieron'} ${parts.join(' y ')}`;
}
