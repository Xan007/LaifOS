import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { PasswordField } from '../vault/screens/PasswordField';
import { formatVaultError } from '../vault/vaultErrors';

export function ChangePasswordModal({
  open,
  onClose,
  onChangePassword,
}: {
  open: boolean;
  onClose: () => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const resetAndClose = () => {
    setCurrent('');
    setNext('');
    setConfirm('');
    setError(null);
    setDone(false);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (next.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (next !== confirm) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setSubmitting(true);
    try {
      await onChangePassword(current, next);
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setError(formatVaultError(err, 'No se pudo cambiar la contraseña.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} label="Cambiar contraseña maestra" size="sm">
      <div className="space-y-4">
        <div
          data-sheet-grip
          className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden"
        />
        <h3 data-sheet-grip className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
          Cambiar contraseña maestra
        </h3>
        {done ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--ink-soft)]">
              Contraseña actualizada. Todos los registros fueron re-cifrados con una llave nueva.
            </p>
            <div className="flex justify-end">
              <Button type="button" variant="primary" onClick={resetAndClose}>
                Listo
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <PasswordField
              id="chg-current"
              label="Contraseña actual"
              value={current}
              onChange={setCurrent}
              autoComplete="current-password"
              disabled={submitting}
            />
            <PasswordField
              id="chg-new"
              label="Nueva contraseña"
              value={next}
              onChange={setNext}
              placeholder="Mínimo 8 caracteres"
              autoComplete="new-password"
              disabled={submitting}
            />
            <PasswordField
              id="chg-confirm"
              label="Confirmar nueva contraseña"
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
              disabled={submitting}
            />
            {error && (
              <p role="alert" className="text-xs text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-4">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="quiet" onClick={resetAndClose} disabled={submitting}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Re-cifrando…' : 'Cambiar contraseña'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
