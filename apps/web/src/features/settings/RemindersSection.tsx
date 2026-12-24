import { useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { Bell, Send } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import {
  DEFAULT_REMINDER_MESSAGE,
  disablePushReminders,
  enablePushReminders,
  loadReminderConfig,
  pushSupportStatus,
  saveReminderConfig,
  sendPushTest,
  updatePushPreferences,
  type ReminderConfig,
} from '../reminders/pushClient';
import { ReminderScheduleControls } from './ReminderScheduleControls';

export function RemindersSection() {
  const platform = usePlatform();
  const isLocalNative = platform.capabilities.localNotifications;
  const [config, setConfig] = useState<ReminderConfig>(() => loadReminderConfig());
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const support = isLocalNative ? { supported: true } : pushSupportStatus();
  const hasWorkerUrl = config.workerUrl.trim().length > 0;

  const persistLocal = (patch: Partial<ReminderConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    saveReminderConfig(next);
    return next;
  };

  const applyPatch = async (patch: Partial<ReminderConfig>) => {
    const next = persistLocal(patch);
    if (!next.enabled) return;
    setError(null);
    setStatus(null);
    try {
      if (isLocalNative) {
        await platform.notifications.scheduleLocalReminder({
          enabled: true,
          mode: next.mode,
          preferredHour: next.preferredHour,
          inactivityDays: next.inactivityDays,
          customMessage: next.customMessage.trim() || DEFAULT_REMINDER_MESSAGE,
        });
      } else {
        await updatePushPreferences(next);
      }
      setStatus('Preferencias guardadas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron actualizar las preferencias.');
    }
  };

  const handleToggle = async () => {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      if (isLocalNative) {
        if (config.enabled) {
          await platform.notifications.cancelLocalReminder();
          persistLocal({ enabled: false });
          setStatus('Recordatorios locales desactivados.');
        } else {
          await platform.notifications.scheduleLocalReminder({
            enabled: true,
            mode: config.mode,
            preferredHour: config.preferredHour,
            inactivityDays: config.inactivityDays,
            customMessage: config.customMessage.trim() || DEFAULT_REMINDER_MESSAGE,
          });
          persistLocal({ enabled: true });
          setStatus('Recordatorios locales activados en este equipo.');
        }
      } else if (config.enabled) {
        const next = await disablePushReminders(config);
        setConfig(next);
        setStatus('Recordatorios desactivados en este dispositivo.');
      } else {
        const next = await enablePushReminders(config);
        setConfig(next);
        setStatus('Recordatorios activados.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado de los avisos.');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setStatus(null);
    try {
      if (isLocalNative) {
        await platform.notifications.sendLocalTest(config.customMessage.trim() || DEFAULT_REMINDER_MESSAGE);
        setStatus('Aviso local enviado.');
      } else {
        await sendPushTest(config);
        setStatus('Aviso de prueba enviado. Revisa la pantalla de bloqueo.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el aviso de prueba.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-base font-medium text-[var(--ink)]">
          {isLocalNative ? 'Recordatorios locales' : 'Recordatorios discretos'}
        </h2>
        <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
          {isLocalNative
            ? 'Los avisos se programan en este dispositivo y funcionan sin conexión.'
            : 'Opcional y 100% Zero-Knowledge. El Worker solo guarda la suscripción push, tu zona horaria y la hora elegida. Jamás recibe entradas del diario, hábitos ni planes.'}
        </p>
      </div>

      {!support.supported && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-4 py-3 text-xs text-[var(--ink-soft)]">
          {support.reason}
        </div>
      )}

      {!isLocalNative && !hasWorkerUrl && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-4 py-3 text-xs text-[var(--ink-soft)]">
          Todavía no hay una URL de Worker configurada. LaifOS sigue funcionando 100% en local o con Dropbox/Google Drive.
          Si desplegaste tu Worker con claves VAPID, pégala abajo para activar avisos.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Avisos en este dispositivo</span>
          <span className="block text-xs text-[var(--ink-soft)]">
            {isLocalNative
              ? platform.runtime === 'android'
                ? 'Android te pedirá permiso al activarlos. El mensaje puede verse con la pantalla bloqueada.'
                : 'Llegan mientras LaifOS esté abierta, incluso en la bandeja.'
              : 'Pide permiso de notificaciones solo cuando lo activas.'}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label="Activar recordatorios"
          disabled={busy || !support.supported}
          onClick={() => void handleToggle()}
          className="relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-1 transition-colors aria-checked:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span
            className={`size-6 rounded-full bg-[var(--bg-elevated)] transition-transform ${
              config.enabled ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {!isLocalNative && (
        <div className="space-y-2 border-t border-[var(--line)] pt-5">
          <label htmlFor="reminder-worker-url" className="block text-sm font-medium text-[var(--ink)]">
            URL del Cloudflare Worker
          </label>
          <input
            id="reminder-worker-url"
            type="url"
            inputMode="url"
            placeholder="https://laifos-api.tuusuario.workers.dev"
            value={config.workerUrl}
            onChange={(e) => persistLocal({ workerUrl: e.target.value })}
            className="h-11 w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          />
        </div>
      )}

      <ReminderScheduleControls
        config={config}
        isLocalNative={isLocalNative}
        persistLocal={persistLocal}
        applyPatch={applyPatch}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-5">
        <Button
          type="button"
          variant="quiet"
          disabled={testing || (!isLocalNative && (!config.enabled || !hasWorkerUrl))}
          onClick={() => void handleTest()}
          className="inline-flex h-10 items-center gap-2 bg-[var(--bg-elevated)] text-[var(--ink)]"
        >
          <Send className="size-3.5" aria-hidden="true" />
          {testing ? 'Enviando…' : 'Enviar aviso de prueba'}
        </Button>
        {config.enabled && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-soft)]">
            <Bell className="size-3.5" aria-hidden="true" />
            Activo en este dispositivo
          </span>
        )}
      </div>

      {status && (
        <p role="status" className="text-xs text-[var(--ink-soft)]">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </section>
  );
}
