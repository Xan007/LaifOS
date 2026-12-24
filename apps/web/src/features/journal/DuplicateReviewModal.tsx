import { useState } from 'react';
import type { DuplicateJournalGroup } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';

const REASON_LABEL: Record<DuplicateJournalGroup['reason'], string> = {
  prefix: 'Fragmento parcial',
  identical: 'Texto idéntico',
  'conflict-copy': 'Copia en conflicto',
};

function excerpt(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '(Vacío)';
  return clean.length > 140 ? `${clean.slice(0, 140)}…` : clean;
}

export function DuplicateReviewModal({
  open,
  groups,
  onClose,
  onConfirmDelete,
}: {
  open: boolean;
  groups: readonly DuplicateJournalGroup[];
  onClose: () => void;
  onConfirmDelete: (ids: string[]) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const allDuplicateIds = groups.flatMap((group) => group.duplicates.map((dup) => dup.id));

  const handleConfirm = () => {
    setConfirming(true);
    try {
      onConfirmDelete(allDuplicateIds);
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label="Revisar posibles duplicados">
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-[var(--ink)]">Revisar posibles duplicados</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          Encontramos {groups.length === 1 ? '1 grupo' : `${groups.length} grupos`} con copias parciales o repetidas.
          No se ha borrado nada automáticamente. Si confirmas, las copias duplicadas se enviarán a la papelera de sincronización.
        </p>

        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {groups.map((group) => (
            <div key={group.keeper.id} className="space-y-2 border-t border-[var(--line)] pt-3 first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink)]">
                  Se conserva: {group.keeper.title.trim() || 'Sin título'}
                </span>
                <span className="text-xs text-[var(--ink-faint)]">{REASON_LABEL[group.reason]}</span>
              </div>
              <p className="text-xs text-[var(--ink-soft)]">{excerpt(group.keeper.content.plainText)}</p>

              <div className="space-y-1.5 pl-3 border-l border-[var(--line)]">
                {group.duplicates.map((dup) => (
                  <div key={dup.id} className="text-xs text-[var(--ink-faint)]">
                    <span className="font-medium text-[var(--danger)]">Quitar: </span>
                    <span>{dup.title.trim() || 'Sin título'} — {excerpt(dup.content.plainText)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-3">
          <Button type="button" variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={confirming || allDuplicateIds.length === 0}
            onClick={handleConfirm}
          >
            {allDuplicateIds.length === 1 ? 'Quitar 1 duplicado' : `Quitar ${allDuplicateIds.length} duplicados`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
