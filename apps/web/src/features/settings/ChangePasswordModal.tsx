import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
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
  const formId = useId();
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
    <Sheet
      open={open}
      onClose={resetAndClose}
      label="Cambiar contraseña maestra"
      size="sm"
      footer={(
        <div className="app-sheet-actions">
          {done ? (
            <Button type="button" variant="primary" onClick={resetAndClose}>
              Listo
            </Button>
          ) : (
            <>
              <Button type="button" variant="quiet" onClick={resetAndClose} disabled={submitting}>
                Cancelar
              </Button>
              <Button type="submit" form={formId} variant="primary" disabled={submitting}>
                {submitting ? 'Re-cifrando…' : 'Cambiar contraseña'}
              </Button>
            </>
          )}
        </div>
      )}
    >
      <div className="space-y-4">
        {done ? (
          <p className="text-sm text-[var(--ink-soft)]">
            Contraseña actualizada. Todos los registros fueron re-cifrados con una llave nueva.
          </p>
        ) : (
          <form id={formId} onSubmit={handleSubmit} className="space-y-4">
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
          </form>
        )}
      </div>
    </Sheet>
  );
}
