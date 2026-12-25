import { UpdateNotice } from '../../updates/UpdateNotice';
import { NativeAccess } from './NativeDownloadModal';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Fingerprint, LockOpen } from 'lucide-react';
import { vaultEase, vaultMotion } from '../../../lib/motion';
import { formatVaultError } from '../vaultErrors';
import { PasswordField } from './PasswordField';
import { VaultEmblem, type VaultEmblemState } from './VaultEmblem';
import { VaultSubmitButton, type VaultSubmitStatus } from './VaultSubmitButton';

export function UnlockScreen({
  onUnlock,
  onUnlockWithPasskey,
  onEnterSealed,
  onOpenRestore,
  pendingWorkoutName,
  resumableWorkoutName,
  onResumeLockedWorkout,
}: {
  onUnlock: (password: string) => Promise<void>;
  onUnlockWithPasskey?: () => Promise<void>;
  onEnterSealed: () => void;
  onOpenRestore: () => void;
  pendingWorkoutName?: string | null;
  resumableWorkoutName?: string | null;
  onResumeLockedWorkout?: () => void;
}) {
  const reduce = useReducedMotion();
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

  const enter = (delay: number, distance: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.16 } }
      : vaultMotion.enter(delay, distance);

  return (
    <div className="w-full space-y-7">
      <motion.header {...enter(0, 8)} className="space-y-4 text-center">
        <VaultEmblem state={emblemState} typePulse={typePulse} errorKey={errorKey} />
        <div className="space-y-1.5">
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
            {pendingWorkoutName ? 'Entreno listo' : 'Tu bóveda'}
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">
            {pendingWorkoutName
              ? 'Desbloquea para guardarlo cifrado'
              : 'Todo cifrado en este dispositivo'}
          </p>
        </div>
      </motion.header>

      <motion.form {...enter(0.05, 6)} onSubmit={handleUnlock} className="space-y-4">
        <PasswordField
          id="unlock-password"
          label="Contraseña maestra"
          value={password}
          onChange={(next) => {
            setPassword(next);
            if (error) setError(null);
          }}
          onTypePulse={triggerTypingPulse}
          placeholder="Escribe tu clave"
          autoComplete="current-password"
          autoFocus
          disabled={submitStatus !== 'idle'}
          invalid={Boolean(error)}
          shakeKey={errorKey}
        />

        <div className="min-h-5 px-0.5" aria-live="polite">
          <AnimatePresence initial={false}>
            {error && (
              <motion.p
                key={errorKey}
                role="alert"
                initial={{ opacity: 0, y: reduce ? 0 : -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: vaultEase }}
                className="text-xs font-medium text-[var(--danger)]"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <VaultSubmitButton
          status={submitStatus}
          idleLabel="Entrar"
          loadingLabel="Abriendo"
          successLabel="Lista"
        />

        {onUnlockWithPasskey && (
          <button
            type="button"
            disabled={submitStatus !== 'idle'}
            onClick={async () => {
              setError(null);
              setSubmitStatus('loading');
              try {
                await onUnlockWithPasskey();
                setSubmitStatus('success');
              } catch (err) {
                setSubmitStatus('idle');
                setError(formatVaultError(err, 'No se pudo desbloquear con huella.'));
                setErrorKey((prev) => prev + 1);
              }
            }}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--ink)] transition-colors hover:border-[color-mix(in_oklch,var(--ink)_20%,transparent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-60"
          >
            <Fingerprint className="size-4" aria-hidden="true" />
            Desbloquear con huella / Passkey
          </button>
        )}
      </motion.form>

      <motion.div {...enter(0.1, 0)} className="space-y-4 border-t border-[var(--line)] pt-5">
        {resumableWorkoutName && onResumeLockedWorkout && (
          <button
            type="button"
            onClick={onResumeLockedWorkout}
            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg-inset)] px-4 text-left text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <span className="truncate">Volver al entreno en curso ({resumableWorkoutName})</span>
            <ArrowRight className="size-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onEnterSealed}
          onPointerEnter={() => setSealedHover(true)}
          onPointerLeave={() => setSealedHover(false)}
          onFocus={() => setSealedHover(true)}
          onBlur={() => setSealedHover(false)}
          className="group flex min-h-14 w-full cursor-pointer items-center gap-3.5 rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)]/65 px-4 py-3 text-left transition-[background-color,border-color] duration-150 hover:border-[color-mix(in_oklch,var(--ink)_20%,transparent)] hover:bg-[var(--bg-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--bg-inset)] text-[var(--ink-soft)] transition-colors group-hover:text-[var(--ink)]">
            <LockOpen className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-[var(--ink)]">Modo sellado</span>
            <span className="block text-xs text-[var(--ink-soft)]">Escribir sin abrir la bóveda</span>
          </span>
          <ArrowRight
            className="size-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 group-hover:translate-x-[3px] group-hover:text-[var(--ink)]"
            aria-hidden="true"
          />
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={onOpenRestore}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-md px-3 text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          >
            Restaurar respaldo .laifos
          </button>
        </div>
      </motion.div>
      {submitStatus === 'idle' && !password && <UpdateNotice />}
      <NativeAccess/>
    </div>
  );
}
