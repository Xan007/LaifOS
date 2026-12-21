import { useState, type FormEvent } from 'react';
import { SyncHttpError } from '@laifos/core';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { PasswordField } from '../vault/screens/PasswordField';
import { VaultSubmitButton } from '../vault/screens/VaultSubmitButton';
import { checkServer, defaultServer } from './connection';

interface ConnectCloudScreenProps {
  initialServer?: string;
  initialAccount?: string;
  onRegister?: (server: string, alias: string) => Promise<void>;
  onBack?: () => void;
  onConnect: (params: {
    serverUrl: string;
    accountKey: string;
    password: string;
    totpCode?: string;
    recoveryCode?: string;
  }) => Promise<void>;
}

const fieldClass =
  'access-input h-12 w-full rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-[border-color] duration-150 focus:border-[color-mix(in_oklch,var(--ink)_28%,transparent)] disabled:opacity-60';

export function ConnectCloudScreen({ onBack, onConnect, onRegister, initialServer, initialAccount }: ConnectCloudScreenProps) {
  const [register, setRegister] = useState(Boolean(onRegister));
  const preset = initialServer || defaultServer;
  const [serverUrl, setServerUrl] = useState(preset);
  const [custom, setCustom] = useState(!preset);
  const [testing, setTesting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [accountKey, setAccountKey] = useState(initialAccount || '');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const probe = async () => {
    setTesting(true);
    setVerified(false);
    setError(null);
    try {
      const origin = await checkServer(serverUrl);
      setVerified(true);
      return origin;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo probar la conexión.');
      setErrorKey((prev) => prev + 1);
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || testing) return;
    const alias = accountKey.trim();
    if (alias.length < 2 || alias.length > 120) {
      setError('Escribe un alias de 2 a 120 caracteres.');
      setErrorKey((prev) => prev + 1);
      return;
    }
    if (!register && !password) {
      setError('Escribe tu contraseña maestra.');
      setErrorKey((prev) => prev + 1);
      return;
    }
    setBusy(true);
    try {
      const server = await probe();
      if (!server) return;
      if (register && onRegister) return await onRegister(server, alias);
      await onConnect({
        serverUrl: server,
        accountKey: accountKey.trim(),
        password,
        ...( /^\d{6}$/.test(totpCode.trim()) ? { totpCode: totpCode.trim() } :
          { recoveryCode: totpCode.trim() || undefined }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo conectar.';
      if (err instanceof SyncHttpError && err.code === 'TOTP_REQUIRED') {
        setNeedsTotp(true);
        setError('Esta bóveda tiene 2FA activo. Escribe el código de 6 dígitos o un código de recuperación.');
      } else {
        setError(err instanceof TypeError ? 'Se perdió la conexión. Vuelve a intentarlo.' : msg);
      }
      setErrorKey((prev) => prev + 1);
    } finally {
      setBusy(false);
    }
  };

  const inAccess = !onRegister;

  return (
    <div className={inAccess ? 'w-full space-y-6' : 'max-w-md space-y-6'}>
      <header className="space-y-3">
        {inAccess && onBack && (
          <button
            type="button"
            onClick={onBack}
            className="group inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" aria-hidden="true" />
            <span>Volver</span>
          </button>
        )}
        <div className="space-y-1">
          <h1 className={inAccess ? 'text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)]' : 'text-lg font-semibold tracking-tight text-[var(--ink)]'}>
            {register ? 'Servidor propio (Cloudflare)' : 'Conectar servidor propio'}
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">
            {register
              ? 'Crea tu espacio cifrado en tu Worker y sube lo que ya tienes aquí.'
              : 'Tu contraseña nunca sale de este dispositivo'}
          </p>
        </div>
      </header>

      <form noValidate onSubmit={handleSubmit}>
        <fieldset disabled={busy || testing} className="min-w-0 space-y-4">
          {preset && (
            <div className="space-y-1 text-xs text-[var(--ink-soft)]">
              <p className="break-all">
                {initialServer ? 'Servidor del enlace' : 'Servidor configurado'}{' '}
                <strong className="font-medium text-[var(--ink)]">{preset}</strong>
              </p>
              <button
                type="button"
                aria-expanded={custom}
                className="cursor-pointer py-1 text-xs text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--ink)]"
                onClick={() => {
                  setCustom(!custom);
                  setServerUrl(custom ? preset : '');
                  setVerified(false);
                  setError(null);
                }}
              >
                {custom ? 'Usar servidor configurado' : 'Usar otro servidor'}
              </button>
            </div>
          )}

          {custom && (
            <div className="space-y-2">
              <label htmlFor="cloud-url" className="block text-xs font-medium text-[var(--ink-soft)]">
                Dirección de tu servidor Cloudflare
              </label>
              <input
                id="cloud-url"
                type="url"
                value={serverUrl}
                onChange={(e) => {
                  setServerUrl(e.target.value);
                  setVerified(false);
                  setError(null);
                }}
                placeholder="https://laifos-api.tuusuario.workers.dev"
                className={fieldClass}
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void probe()}
                  className="cursor-pointer rounded-md py-1 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                >
                  {testing ? 'Probando…' : 'Probar conexión'}
                </button>
                {verified && (
                  <span role="status" className="text-xs text-[var(--accent)]">
                    Servidor conectado
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="cloud-account" className="block text-xs font-medium text-[var(--ink-soft)]">
              Alias de la bóveda
            </label>
            <input
              id="cloud-account"
              type="text"
              value={accountKey}
              onChange={(e) => setAccountKey(e.target.value)}
              placeholder="tu-alias"
              autoComplete="username"
              className={fieldClass}
            />
          </div>

          {!register && (
            <PasswordField
              id="cloud-password"
              label="Contraseña maestra"
              value={password}
              onChange={(next) => {
                setPassword(next);
                if (error) setError(null);
              }}
              placeholder="Tu contraseña"
              autoComplete="current-password"
              invalid={Boolean(error && !needsTotp)}
              shakeKey={errorKey}
            />
          )}

          {!register && needsTotp ? (
            <div className="space-y-2">
              <label htmlFor="cloud-totp" className="block text-xs font-medium text-[var(--ink-soft)]">
                Código 2FA (6 dígitos o recuperación)
              </label>
              <input
                id="cloud-totp"
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                inputMode="text"
                autoComplete="one-time-code"
                className={`${fieldClass} tracking-widest`}
              />
            </div>
          ) : null}

          <div className="min-h-5 px-0.5" aria-live="polite">
            {error && (
              <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {inAccess ? (
              <VaultSubmitButton
                status={busy ? 'loading' : 'idle'}
                idleLabel="Conectar y sincronizar"
                loadingLabel="Conectando"
              />
            ) : (
              <>
                <Button
                  type="submit"
                  disabled={busy}
                  className="h-11 w-full cursor-pointer rounded-[14px] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-ink)] disabled:opacity-60"
                >
                  {register
                    ? busy
                      ? 'Subiendo…'
                      : 'Subir mi bóveda por primera vez'
                    : busy
                      ? 'Conectando y descifrando…'
                      : 'Conectar y sincronizar'}
                </Button>
                <Button
                  variant="quiet"
                  className="min-h-11"
                  onClick={() => {
                    setRegister(!register);
                    setPassword('');
                    setTotpCode('');
                    setNeedsTotp(false);
                    setError(null);
                  }}
                >
                  {register ? 'Ya tengo mi bóveda en la nube (iniciar sesión)' : 'Volver'}
                </Button>
              </>
            )}
          </div>
        </fieldset>
      </form>
    </div>
  );
}
