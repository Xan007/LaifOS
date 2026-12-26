import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { RestoreProgressBar } from '../../../components/ui/RestoreProgressBar';
import { formatVaultError } from '../vaultErrors';
import { PasswordField } from './PasswordField';
import { VaultSubmitButton, type VaultSubmitStatus } from './VaultSubmitButton';

export function RestoreBackupScreen({
  onRestore,
  onBack,
}: {
  onRestore: (password: string, fileBytes: Uint8Array) => Promise<void>;
  onBack: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [submitStatus, setSubmitStatus] = useState<VaultSubmitStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);

  const handleFilePicked = (picked: File | null) => {
    setFile(picked);
    setError(null);
    setConfirmed(false);
    setPassword('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitStatus !== 'idle') return;
    if (!confirmed) { setError('Confirma la restauración para continuar.'); return; }
    if (!file) {
      setError('Selecciona un archivo .laifos.');
      setErrorKey((prev) => prev + 1);
      return;
    }
    if (!password) {
      setError('Escribe la contraseña de ese respaldo.');
      setErrorKey((prev) => prev + 1);
      return;
    }
    setError(null);
    setSubmitStatus('loading');
    try {
      const buffer = await file.arrayBuffer();
      await onRestore(password, new Uint8Array(buffer));
      setSubmitStatus('success');
      setPassword('');
    } catch (err) {
      setSubmitStatus('idle');
      setError(formatVaultError(err, 'No se pudo restaurar el respaldo.'));
      setErrorKey((prev) => prev + 1);
    }
  };

  return (
    <div className="w-full space-y-6">
      <header className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="group inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" aria-hidden="true" />
          <span>Volver</span>
        </button>
        <div className="space-y-1">
          <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
            Restaurar respaldo
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">
            Elige un archivo .laifos guardado en este dispositivo
          </p>
        </div>
      </header>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-[var(--ink-soft)]">
          Archivo .laifos
        </span>
        <input
          ref={inputRef}
          type="file"
          accept=".laifos"
          className="sr-only"
          onChange={(e) => {
            handleFilePicked(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="group flex h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-left text-sm transition-[border-color,background-color] duration-150 hover:border-[color-mix(in_oklch,var(--ink)_22%,transparent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <span className={`truncate ${file ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'}`}>
            {file ? file.name : 'Seleccionar archivo…'}
          </span>
          <Upload className="size-4 shrink-0 text-[var(--ink-soft)] transition-transform duration-150 group-hover:-translate-y-0.5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <PasswordField
          id="restore-password"
          label="Contraseña del respaldo"
          value={password}
          onChange={(next) => {
            setPassword(next);
            if (error) setError(null);
          }}
          placeholder="Tu contraseña"
          autoComplete="current-password"
          disabled={submitStatus !== 'idle'}
          invalid={Boolean(error)}
          shakeKey={errorKey}
        />

        <div className="min-h-5 px-0.5" aria-live="polite">
          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {error}
            </p>
          )}
        </div>

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>
          Entiendo que esta copia reemplazará la bóveda local si existe.
        </label>
        <VaultSubmitButton
          status={submitStatus}
          idleLabel="Restaurar y entrar"
          loadingLabel="Restaurando"
          successLabel="Lista"
        />
        {submitStatus === 'loading' && (
          <RestoreProgressBar label="Descifrando y verificando tu respaldo…" />
        )}
      </form>
    </div>
  );
}
