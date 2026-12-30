import type { Campus } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TodaySheet } from '../today/TodaySheet';
import { WEEKDAYS_SHORT } from './campusSchedule';

export function CampusMcpSheet({
  campus,
  shared,
  busy,
  onClose,
  onShare,
  onWithdraw,
}: {
  campus: Pick<Campus, 'classes' | 'links'>;
  shared?: Campus;
  busy: boolean;
  onClose: () => void;
  onShare: () => Promise<boolean>;
  onWithdraw: () => Promise<boolean>;
}) {
  const hasContent = campus.classes.length > 0 || campus.links.length > 0;

  return (
    <TodaySheet title="Acceso MCP de Universidad" close={() => { if (!busy) onClose(); }}
      footer={(
        <div className="app-sheet-actions">
          {shared && (
            <Button
              variant="danger"
              disabled={busy}
              className="app-sheet-actions-start"
              onClick={async () => {
                const ok = await onWithdraw();
                if (ok) onClose();
              }}
            >
              Retirar acceso MCP
            </Button>
          )}
          <Button variant="quiet" disabled={busy} onClick={onClose}>Cerrar</Button>
          {hasContent && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={async () => {
                const ok = await onShare();
                if (ok) onClose();
              }}
            >
              Compartir esta copia
            </Button>
          )}
        </div>
      )}
    >
      <div className="grid gap-4 text-sm">
        <p className="text-[var(--ink-soft)]">
          Tu horario siempre es privado. Solo si compartes una copia, el MCP podrá consultar tus
          clases y las direcciones completas de tus enlaces al sincronizar.
        </p>

        <p role="status" className="text-xs font-medium text-[var(--ink-soft)]">
          {shared
            ? `Copia compartida del ${new Date(shared.updatedAt).toLocaleString('es')}. Los cambios nuevos quedan privados hasta volver a compartir.`
            : 'Aún no compartida con MCP.'}
        </p>

        {hasContent && (
          <div className="max-h-[38dvh] space-y-4 overflow-y-auto border-t border-[var(--line)] pt-3">
            {campus.classes.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-[var(--ink-soft)]">
                  Clases incluidas ({campus.classes.length})
                </h3>
                <ul className="divide-y divide-[var(--line)]">
                  {campus.classes.map((slot) => (
                    <li key={slot.id} className="flex items-baseline justify-between gap-3 py-2 text-xs">
                      <span className="min-w-0 truncate font-medium text-[var(--ink)]">{slot.title}</span>
                      <span className="shrink-0 tabular-nums text-[var(--ink-soft)]">
                        {WEEKDAYS_SHORT[slot.day]} {slot.start}–{slot.end}
                        {slot.room ? ` / ${slot.room}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {campus.links.length > 0 && (
              <section className="space-y-1.5">
                <h3 className="text-xs font-medium text-[var(--ink-soft)]">
                  Enlaces incluidos ({campus.links.length})
                </h3>
                <ul className="divide-y divide-[var(--line)]">
                  {campus.links.map((link) => (
                    <li key={link.id} className="py-2 text-xs">
                      <span className="block font-medium text-[var(--ink)]">{link.title}</span>
                      <span className="block wrap-anywhere text-[var(--ink-soft)]">{link.url}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </TodaySheet>
  );
}
