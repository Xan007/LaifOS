import { useContext, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { morningStartDaySchema, sharedMorningId, type MorningStartDay } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { MorningContext } from '../today/hooks/useMorning';
import { useVault } from '../vault/VaultContext';
import { MorningVoiceSettings } from './MorningVoiceSettings';
import { PreferenceSwitch } from './PreferenceSwitch';

const stepStatus = { done: 'hecho', skipped: 'para después', pending: 'pendiente' };
const dayStatus = { completed: 'terminado', dismissed: 'descartado', pending: 'sin empezar', in_progress: 'en curso' };

function ShareMorning({ day }: { day: MorningStartDay }) {
  const { getRepo, sync, refreshData } = useVault();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function share() {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const copy: MorningStartDay = {
        id: sharedMorningId(day.date), date: day.date, mode: day.mode, status: day.status,
        steps: day.steps.map(({ id, label, status, rescue }) => ({ id, label, status, rescue })),
        startedAt: day.startedAt ? now : null, updatedAt: now,
        note: day.note?.source === 'mcp' ? day.note : null,
      };
      await getRepo().put('morning_start', morningStartDaySchema, copy, { updatedAt: now });
      await refreshData('morning_start');
      setMessage('Copia guardada. Estará disponible al sincronizar.');
      if (sync.provider !== 'local') void sync.syncQuiet().catch(() => undefined);
    } catch {
      setMessage('No se guardó la copia. Vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3">Compartir el arranque de hoy con Gemini</summary>
      <p className="max-w-lg text-[var(--ink-soft)]">
        El servidor MCP y los clientes con permiso de lectura podrán leer esta copia tras sincronizar.
        Los cambios que hagas después en LaifOS se quedan privados hasta que vuelvas a compartir.
      </p>
      <p className="mt-3">{day.date}, {day.freeUntil && day.status === 'completed' ? 'tiempo terminado' : dayStatus[day.status]}, modo {day.mode === 'normal' ? 'normal' : 'rápido'}</p>
      {day.note?.source === 'mcp' && <p className="wrap-anywhere">{day.note.text}</p>}
      <ol className="my-3 list-inside list-decimal">
        {day.steps.map(s => <li key={s.id} className="wrap-anywhere">{s.label} ({stepStatus[s.status]})</li>)}
      </ol>
      <Button variant="quiet" disabled={busy} onClick={() => void share()}>Confirmar y compartir copia</Button>
      <p role="status">{message}</p>
    </details>
  );
}

export function MorningSettings() {
  const state = useContext(MorningContext);
  const { saveSettings } = useVault();
  const [draft, setDraft] = useState<string[]>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (!state) return null;
  const { config, day } = state;
  const labels = draft ?? config.steps.map(s => s.label);
  async function save(enabled: boolean, edit = false, guided = config.guided, spokenGreeting = config.spokenGreeting) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const steps = edit ? labels.map((label, i) => ({
        id: 'step-' + i, label: label.trim(), rescue: i < Math.min(2, labels.length - 1),
      })) : config.steps;
      await saveSettings({ morningStart: { ...config, enabled, guided, spokenGreeting, steps } });
      if (edit) setDraft(undefined);
    } catch {
      setError('No se guardó el arranque. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="space-y-3">
      <PreferenceSwitch label="Arranque de mañana" on={config.enabled} toggle={() => void save(!config.enabled)} />
      {config.enabled && <>
        <p className="text-xs text-[var(--ink-soft)]">
          {config.guided ? 'Un paso a la vez.' : 'Dos minutos automáticos al abrir Hoy.'}
          {day?.startedAt && ' Los cambios se aplican mañana.'}
        </p>
        <PreferenceSwitch label="Escuchar un saludo al despertar" on={!!config.spokenGreeting}
          toggle={() => void save(true, false, config.guided, !config.spokenGreeting)} />
        {config.spokenGreeting && <MorningVoiceSettings />}
        <PreferenceSwitch label="Usar guía paso a paso" on={!!config.guided}
          toggle={() => void save(true, false, !config.guided)} />
        {config.guided && <>
        <div className="divide-y divide-[var(--line)]">
          {labels.map((label, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="text-xs text-[var(--ink-soft)]">{i + 1}</span>
              <input className="min-h-12 min-w-0 flex-1 rounded-lg px-1 text-sm" aria-label={`Paso ${i + 1}`}
                maxLength={120} value={label} disabled={saving}
                onChange={event => setDraft(labels.map((v, j) => i === j ? event.target.value : v))} />
              {labels.length > 2 && <Button variant="close" disabled={saving} aria-label={`Quitar paso ${i + 1}`}
                onClick={() => setDraft(labels.filter((_, j) => i !== j))}><X size={16} /></Button>}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          {labels.length < 4 && <Button variant="quiet" disabled={saving} className="inline-flex min-h-11 items-center gap-2"
            onClick={() => setDraft([...labels, ''])}><Plus size={16} /> Añadir paso</Button>}
          {draft && <Button variant="primary" disabled={saving || labels.some(v => !v.trim())}
            onClick={() => void save(true, true)}>Guardar pasos</Button>}
        </div>
        </>}
        {day && <ShareMorning key={day.date} day={day} />}
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
