import { CancelAuthorization } from '../../sync/CancelAuthorization';
import { ArrowRight, Cloud, HardDrive, Server, Upload } from 'lucide-react';
import { ids, names } from '../../sync/oauth';
import { useVault } from '../VaultContext';

interface RecoveryDoorsProps {
  onOpenRestore: () => void;
  onOpenConnectCloud: () => void;
}

const rowBase =
  'group flex min-h-[58px] w-full items-center gap-3.5 rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)]/65 px-4 py-3 text-left transition-[background-color,border-color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]';

export function RecoveryDoors({ onOpenRestore, onOpenConnectCloud }: RecoveryDoorsProps) {
  const { access } = useVault().sync;

  const cloudProviders = [
    {
      id: 'dropbox' as const,
      title: `Traer desde ${names.dropbox}`,
      subtitle: 'Tu carpeta privada cifrada',
      icon: Cloud,
      configured: Boolean(ids.dropbox),
    },
    {
      id: 'gdrive' as const,
      title: `Traer desde ${names.gdrive}`,
      subtitle: 'Respaldo oculto en Drive',
      icon: HardDrive,
      configured: Boolean(ids.gdrive),
    },
  ];

  return (
    <div className="space-y-2.5">
      {cloudProviders.map(({ id, title, subtitle, icon: Icon, configured }) =>
        configured ? (
          <button
            key={id}
            type="button"
            disabled={access.busy}
            onClick={() => void access.connect(id)}
            className={`${rowBase} cursor-pointer hover:border-[color-mix(in_oklch,var(--ink)_20%,transparent)] hover:bg-[var(--bg-elevated)] disabled:opacity-60`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--bg-inset)] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[var(--ink)]">{title}</span>
              <span className="block text-xs text-[var(--ink-soft)]">{subtitle}</span>
            </span>
            <ArrowRight
              className="size-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 group-hover:translate-x-[3px] group-hover:text-[var(--ink)]"
              aria-hidden="true"
            />
          </button>
        ) : (
          <div
            key={id}
            aria-disabled="true"
            className={`${rowBase} cursor-not-allowed opacity-60`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--bg-inset)] text-[var(--ink-faint)]">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-[var(--ink-soft)]">{title}</span>
              <span className="block text-xs text-[var(--ink-faint)]">{subtitle}</span>
            </span>
            <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-faint)]">
              No configurado
            </span>
          </div>
        ),
      )}

      <button
        type="button"
        onClick={onOpenRestore}
        className={`${rowBase} cursor-pointer hover:border-[color-mix(in_oklch,var(--ink)_20%,transparent)] hover:bg-[var(--bg-elevated)]`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--bg-inset)] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">
          <Upload className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Archivo .laifos</span>
          <span className="block text-xs text-[var(--ink-soft)]">Importa un respaldo local cifrado</span>
        </span>
        <ArrowRight
          className="size-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 group-hover:translate-x-[3px] group-hover:text-[var(--ink)]"
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={onOpenConnectCloud}
        className={`${rowBase} cursor-pointer hover:border-[color-mix(in_oklch,var(--ink)_20%,transparent)] hover:bg-[var(--bg-elevated)]`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--bg-inset)] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">
          <Server className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Servidor propio (Cloudflare)</span>
          <span className="block text-xs text-[var(--ink-soft)]">Conecta tu Worker cifrado E2EE</span>
        </span>
        <ArrowRight
          className="size-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 group-hover:translate-x-[3px] group-hover:text-[var(--ink)]"
          aria-hidden="true"
        />
      </button>

      {access.busy && (
        <p role="status" className="pt-1 text-center text-xs text-[var(--ink-soft)]">
          Conectando…
        </p>
      )}
      <CancelAuthorization/>
      {access.error && (
        <p role="alert" className="pt-1 text-center text-xs font-medium text-[var(--danger)]">
          {access.error}
        </p>
      )}
    </div>
  );
}
