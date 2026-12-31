import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Fingerprint } from 'lucide-react';
import { usePlatform } from '@laifos/platform';
import { formatVaultError } from '../vaultErrors';
import { PasswordField } from './PasswordField';
import { VaultEmblem, type VaultEmblemState } from './VaultEmblem';
import { VaultSubmitButton, type VaultSubmitStatus } from './VaultSubmitButton';

export function UnlockScreen({
  onUnlock, automatic = false,
  onUnlockWithPasskey,
  onEnterSealed,
  onOpenRestore,
  pendingWorkoutName,
  resumableWorkoutName,
  onResumeLockedWorkout,
  pendingShopping,
  resumableShoppingKind,
  onResumeLockedShopping,
}: {
  automatic?: boolean;
  onUnlock: (password: string) => Promise<void>;
  onUnlockWithPasskey?: () => Promise<void>;
  onEnterSealed: () => void;
  onOpenRestore: () => void;
  pendingWorkoutName?: string | null;
  resumableWorkoutName?: string | null;
  onResumeLockedWorkout?: () => void;
  pendingShopping?: boolean;
  resumableShoppingKind?: 'store' | 'cook' | null;
  onResumeLockedShopping?: () => void;
}) {
  const android = usePlatform().runtime === 'android';
  const [manual, setManual] = useState(false);
  const biometric = (android || automatic) && onUnlockWithPasskey && !manual;
  const [password, setPassword] = useState('');
  const [submitStatus, setSubmitStatus] = useState<VaultSubmitStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [typePulse, setTypePulse] = useState(0);
  const [sealedHover, setSealedHover] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  const triggerTypingPulse = () => {
    // Wrap modulo 8 so no counter value ever mirrors password length.
    setTypePulse((prev) => (prev + 1) % 8);
    setIsTyping(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setIsTyping(false), 700);
  };

  const emblemState: VaultEmblemState =
    submitStatus === 'success'
      ? 'unlocked'
      : submitStatus === 'loading'
        ? 'verifying'
        : error
          ? 'error'
          : sealedHover
            ? 'sealed'
            : isTyping
              ? 'typing'
              : 'idle';

  const handleUnlock = async (event: FormEvent) => {
    event.preventDefault();
    if (submitStatus !== 'idle') return;
    if (!password) {
      setError('Escribe tu contraseña maestra.');
      setErrorKey((prev) => prev + 1);
      return;
    }
    setError(null);
    setSubmitStatus('loading');
    try {
      await onUnlock(password);
      setSubmitStatus('success');
      setPassword('');
    } catch (err) {
      setSubmitStatus('idle');
      setError(formatVaultError(err, 'No se pudo abrir la bóveda.'));
      setErrorKey((prev) => prev + 1);
    }
  };

  async function authenticate() {
    if (!onUnlockWithPasskey || submitStatus !== 'idle') return;
    setSubmitStatus('loading');
    try { await onUnlockWithPasskey(); }
    catch {
      setManual(true);
      setError('No se pudo verificar tu identidad. Usa tu contraseña o vuelve a intentarlo.');
      setSubmitStatus('idle');
    }
  }

  const attempted = useRef(false);
  useEffect(() => {
    if (!automatic || !biometric || attempted.current || password) return;
    const tryUnlock = () => {
      if (document.hidden || attempted.current) return;
      attempted.current = true;
      void authenticate();
    };
    tryUnlock();
    document.addEventListener('visibilitychange', tryUnlock);
    return () => document.removeEventListener('visibilitychange', tryUnlock);
  }, [automatic, biometric, password]);

  const hour = new Date().getHours();
  const greeting = hour < 6 || hour >= 19 ? 'Buenas noches' : hour < 12 ? 'Buenos días' : 'Buenas tardes';
  const busy = submitStatus !== 'idle';
  const link = 'min-h-11 cursor-pointer rounded-xl px-3 text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]';
  return (
    <section className="mx-auto max-w-[352px] text-center text-[var(--ink)]">
      <VaultEmblem state={emblemState} typePulse={typePulse} errorKey={errorKey}/>
      <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em]">LaifOS</h1>
      <p className="mt-2 mb-8 text-[var(--ink-soft)]">
        {pendingWorkoutName != null
          ? 'Desbloquea para guardar tu entreno cifrado'
          : pendingShopping
            ? 'Desbloquea para guardar tu compra cifrada'
            : greeting}
      </p>
      {!biometric && <form className="space-y-4 text-left" onSubmit={handleUnlock}>
        <PasswordField id="unlock-password" label="Contraseña maestra" value={password}
          onChange={v => { setPassword(v); setError(null); }} autoComplete="current-password"
          autoFocus={manual || (typeof matchMedia !== 'undefined' && matchMedia('(min-width: 768px)').matches)} onTypePulse={triggerTypingPulse}
          invalid={!!error} shakeKey={errorKey} disabled={busy}/>
        <VaultSubmitButton status={submitStatus} idleLabel="Desbloquear" loadingLabel="Abriendo…"/>
      </form>}
      {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
      {onUnlockWithPasskey && <button disabled={busy} onClick={authenticate}
        className={'mt-2 inline-flex w-full items-center justify-center gap-2 ' + (biometric
          ? 'min-h-12 rounded-2xl bg-[var(--accent)] font-medium text-[var(--accent-ink)]' : link)}>
        <Fingerprint size={19}/>{android ? 'Desbloquear con huella' : 'Usar passkey'}
      </button>}
      {biometric && <button disabled={busy} className={link} onClick={() => setManual(true)}>Usar contraseña</button>}
      <div className="mt-5 flex flex-col items-center">
        {onResumeLockedWorkout && <button className={link} onClick={onResumeLockedWorkout}>Retomar {resumableWorkoutName || 'entreno'}</button>}
        {onResumeLockedShopping && (
          <button className={link} onClick={onResumeLockedShopping}>
            {resumableShoppingKind === 'cook' ? 'Retomar receta en cocina' : 'Retomar compra en tienda'}
          </button>
        )}
        <button disabled={busy} className={link} onClick={onEnterSealed}
          onPointerEnter={e => setSealedHover(e.pointerType === 'mouse')} onPointerLeave={() => setSealedHover(false)}>
          Escribir sin desbloquear
        </button>
        <button disabled={busy} className={link + ' text-xs'} onClick={onOpenRestore}>Cambiar o restaurar bóveda</button>
      </div>
    </section>
  );
}
