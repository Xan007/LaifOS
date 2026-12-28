import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { vaultEase, vaultMotion } from '../../../lib/motion';
import { formatVaultError } from '../vaultErrors';
import { PasswordField } from './PasswordField';
import { RecoveryDoors } from './RecoveryDoors';
import { VaultEmblem, type VaultEmblemState } from './VaultEmblem';
import { VaultSubmitButton, type VaultSubmitStatus } from './VaultSubmitButton';

const MIN_PASSWORD_LENGTH = 8;
type OnboardingTab = 'new' | 'existing';

export function OnboardingScreen({
  tab: controlledTab,
  onTabChange,
  onCreate,
  onOpenRestore,
  onOpenConnectCloud,
}: {
  tab?: OnboardingTab;
  onTabChange?: (tab: OnboardingTab) => void;
  onCreate: (password: string) => Promise<void>;
  onOpenRestore: () => void;
  onOpenConnectCloud: () => void;
}) {
  const reduce = useReducedMotion();
  const [localTab, setLocalTab] = useState<OnboardingTab>('new');
  const tab = controlledTab ?? localTab;
  const setTab = (next: OnboardingTab) => {
    setLocalTab(next);
    onTabChange?.(next);
  };
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitStatus, setSubmitStatus] = useState<VaultSubmitStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [typePulse, setTypePulse] = useState(0);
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

  const passwordsMatch =
    confirm.length > 0 && password.length > 0 ? password === confirm : null;

  const emblemState: VaultEmblemState =
    submitStatus === 'success'
      ? 'unlocked'
      : submitStatus === 'loading'
        ? 'verifying'
        : error
          ? 'error'
          : isTyping
            ? 'typing'
            : 'idle';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitStatus !== 'idle') return;
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Usa al menos ${MIN_PASSWORD_LENGTH} caracteres para proteger tu bóveda.`);
      setErrorKey((prev) => prev + 1);
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      setErrorKey((prev) => prev + 1);
      return;
    }

    setSubmitStatus('loading');
    try {
      await onCreate(password);
      setSubmitStatus('success');
      setPassword('');
      setConfirm('');
    } catch (err) {
      setSubmitStatus('idle');
      setError(formatVaultError(err, 'No se pudo crear la bóveda.'));
      setErrorKey((prev) => prev + 1);
    }
  };

  const enter = (delay: number, distance: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.16 } }
      : vaultMotion.enter(delay, distance);

  return (
    <div className="w-full space-y-6">
      <motion.header {...enter(0, 8)} className="space-y-3.5 text-center">
        <VaultEmblem state={emblemState} typePulse={typePulse} errorKey={errorKey} />
        <div className="space-y-1">
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
            {tab === 'new' ? 'Crear bóveda' : 'Traer tu bóveda'}
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">
            {tab === 'new'
              ? <>Tu bóveda se cifra con esta contraseña. Si la olvidas, nadie puede recuperarla por ti.<br />
                Puedes guardar una copia .laifos en cualquier momento o activar tu nube en Ajustes.</>
              : 'Elige cómo quieres recuperar tu espacio cifrado'}
          </p>
        </div>
      </motion.header>

      {/* Tactile segmented control with shared layoutId spring */}
      <motion.div
        {...enter(0.04, 6)}
        role="tablist"
        aria-label="Modo de acceso"
        className="grid grid-cols-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg-elevated)] p-1"
      >
        {(
          [
            { id: 'new', label: 'Nueva bóveda' },
            { id: 'existing', label: 'Ya tengo una' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`relative z-10 min-h-10 cursor-pointer rounded-[10px] px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="onboarding-tab-pill"
                  transition={reduce ? { duration: 0 } : vaultMotion.segment}
                  className="absolute inset-0 -z-10 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)]"
                />
              )}
              {item.label}
            </button>
          );
        })}
      </motion.div>

      <div className="relative min-h-[276px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {tab === 'new' ? (
            <motion.form
              key="new-vault-form"
              initial={{ opacity: 0, y: reduce ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : -6 }}
              transition={vaultMotion.panel}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              <PasswordField
                id="onboarding-password"
                label="Contraseña maestra"
                value={password}
                onChange={(next) => {
                  setPassword(next);
                  if (error) setError(null);
                }}
                onTypePulse={triggerTypingPulse}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                autoFocus
                disabled={submitStatus !== 'idle'}
                invalid={Boolean(error && password.length < MIN_PASSWORD_LENGTH)}
                shakeKey={errorKey}
                showStrength
              />
              <PasswordField
                id="onboarding-confirm"
                label="Confirmar contraseña"
                value={confirm}
                onChange={(next) => {
                  setConfirm(next);
                  if (error) setError(null);
                }}
                onTypePulse={triggerTypingPulse}
                placeholder="Repite tu contraseña"
                autoComplete="new-password"
                disabled={submitStatus !== 'idle'}
                invalid={Boolean(error && password !== confirm)}
                shakeKey={errorKey}
                matched={passwordsMatch}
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
                idleLabel="Crear bóveda"
                loadingLabel="Cifrando"
                successLabel="Lista"
              />
            </motion.form>
          ) : (
            <motion.div
              key="existing-vault-doors"
              initial={{ opacity: 0, y: reduce ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : -6 }}
              transition={vaultMotion.panel}
            >
              <RecoveryDoors
                onOpenRestore={onOpenRestore}
                onOpenConnectCloud={onOpenConnectCloud}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
