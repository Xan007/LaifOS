import { useRef, useState, type FormEvent } from 'react';
import { Download, KeyRound, Lock, ShieldCheck, Upload } from 'lucide-react';
import type { UserSettings } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { PasswordField } from '../vault/screens/PasswordField';
import { AutoLockOptions } from './AutoLockOptions';
import { formatVaultError } from '../vault/vaultErrors';
import { ChangePasswordModal } from './ChangePasswordModal';
import { PasskeyToggleRow } from './PasskeyToggleRow';

export function SecuritySection({
  settings,
  onSaveSettings,
  onLockVault,
  onChangePassword,
  onExportBackup,
  onImportBackup,
}: {
  settings: UserSettings;
  onSaveSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onLockVault: () => void;
  onChangePassword: (current: string, next: string) => Promise<void>;
  onExportBackup: () => Promise<Uint8Array>;
  onImportBackup: (password: string, fileBytes: Uint8Array) => Promise<void>;
}) {
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [importPassword, setImportPassword] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const closeImportModal = () => {
    setPendingFile(null);
    setImportPassword('');
    setImportError(null);
  };

  const handleExport = async () => {
    setExporting(true);
    setNotice(null);
    try {
      const bytes = await onExportBackup();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `laifos-backup-${dateStr}.laifos`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Respaldo .laifos descargado.');
    } catch (err) {
      setNotice(formatVaultError(err, 'No se pudo exportar el respaldo.'));
    } finally {
      setExporting(false);
    }
  };

  const handleImportSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!pendingFile) return;
    setImportError(null);
    setImporting(true);
    try {
      const bytes = new Uint8Array(await pendingFile.arrayBuffer());
      await onImportBackup(importPassword, bytes);
      setPendingFile(null);
      setImportPassword('');
      setNotice('Respaldo restaurado correctamente.');
    } catch (err) {
      setImportError(formatVaultError(err, 'No se pudo importar el respaldo.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
              Sesión local
            </h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Atajo rápido para bloquear: Ctrl/Cmd + Shift + L.
            </p>
          </div>
          <Button
            type="button"
            variant="quiet"
            onClick={onLockVault}
            className="inline-flex h-10 items-center gap-2 bg-[var(--bg-inset)] text-[var(--ink)]"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Bloquear ahora
          </Button>
        </div>

        <AutoLockOptions
          minutes={settings.autoLockMinutes}
          change={autoLockMinutes => void onSaveSettings({ autoLockMinutes })}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
          <div className="space-y-1">
            <span className="block text-sm font-medium text-[var(--ink)]">Contraseña maestra</span>
            <span className="block text-xs text-[var(--ink-soft)]">
              Re-cifra toda la bóveda con una nueva llave derivada.
            </span>
          </div>
          <Button
            type="button"
            variant="quiet"
            onClick={() => setPasswordModalOpen(true)}
            className="inline-flex h-10 items-center gap-2 bg-[var(--bg-elevated)] text-[var(--ink)]"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Cambiar contraseña
          </Button>
        </div>

        <PasskeyToggleRow />
      </div>

      <div className="space-y-4 border-t border-[var(--line)] pt-8">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Respaldos .laifos
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Exporta tu bóveda cifrada para guardarla en Drive, Syncthing o USB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="primary"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex h-10 items-center gap-2 px-4 text-xs"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting ? 'Empaquetando…' : 'Exportar backup .laifos'}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".laifos"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              setImportError(null);
              setImportPassword('');
              setPendingFile(file);
            }}
          />
          <Button
            type="button"
            variant="quiet"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 bg-[var(--bg-elevated)] text-[var(--ink)]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Importar backup .laifos
          </Button>
        </div>

        {notice && (
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {notice}
          </p>
        )}
      </div>

      <div className="flex items-start gap-3 border-t border-[var(--line)] pt-6 text-xs text-[var(--ink-soft)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium text-[var(--ink)]">2FA (TOTP)</p>
          <p className="leading-relaxed">
            No se exige código en cada entrada para evitar fricción en días pesados. El módulo RFC
            6238 ya está listo en @laifos/crypto para vincularlo cuando se active la sincronización.
          </p>
        </div>
      </div>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onChangePassword={onChangePassword}
      />

      <Modal
        open={pendingFile !== null}
        onClose={closeImportModal}
        label="Confirmar importación .laifos"
        size="sm"
      >
        <div className="space-y-4">
          <div
            data-sheet-grip
            className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden"
          />
          <h3 data-sheet-grip className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Confirmar importación .laifos
          </h3>
          <form onSubmit={handleImportSubmit} className="space-y-4">
            <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
              Se verificará <strong className="text-[var(--ink)]">{pendingFile?.name}</strong> y, si
              la contraseña coincide, reemplazará los datos locales actuales.
            </p>
            <PasswordField
              id="import-backup-password"
              label="Contraseña del respaldo"
              value={importPassword}
              onChange={setImportPassword}
              autoComplete="current-password"
              disabled={importing}
            />
            {importError && (
              <p role="alert" className="text-xs text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-4">
                {importError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="quiet"
                onClick={closeImportModal}
                disabled={importing}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={importing || !importPassword}>
                {importing ? 'Restaurando…' : 'Reemplazar y restaurar'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </section>
  );
}
