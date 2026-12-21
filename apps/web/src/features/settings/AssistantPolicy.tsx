import { useState } from 'react';
import { Check } from 'lucide-react';
import type { AgentPolicy, UserSettings } from '@laifos/core';
import { Button } from '../../components/ui/Controls';

const choices = {
  auto_safe: [
    'Directo con cuidado',
    'Pregunta antes de borrar, bloquear la bóveda o cambiar permisos. El permiso para compartir datos de la bóveda se pide aparte.',
  ],
  full_auto: [
    'Total sin preguntar',
    'Autoriza compartir el historial y contexto con tu proveedor de IA activo, editar y borrar sin preguntar. Bloquear o exportar no se puede deshacer.',
  ],
  confirm_writes: [
    'Preguntar antes de editar',
    'Pide permiso para cada cambio, incluso al navegar o cambiar el tema. El permiso para compartir datos de la bóveda se pide aparte.',
  ],
} as const;

export function AssistantPolicy({
  assistant,
  saving,
  onSave,
}: {
  saving: boolean;
  assistant: UserSettings['assistant'];
  onSave: (patch: Partial<UserSettings>) => Promise<void>;
}) {
  const active = assistant?.agentPolicy ?? 'auto_safe';
  const [pending, setPending] = useState<AgentPolicy>();
  const [status, setStatus] = useState('');
  async function choose(agentPolicy: AgentPolicy) {
    if (pending || active === agentPolicy) return;
    setPending(agentPolicy);
    setStatus('Guardando…');
    try {
      await onSave({ assistant: { ...assistant, agentPolicy } });
      setStatus('Guardado. Se aplica desde el próximo mensaje.');
    } catch {
      setStatus('No se guardó el cambio. Sigue activa la opción anterior.');
    } finally {
      setPending(undefined);
    }
  }
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Autonomía del asistente</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(choices) as AgentPolicy[]).map((key) => (
          <Button
            key={key}
            type="button"
            variant="quiet"
            disabled={saving || !!pending}
            aria-pressed={active === key}
            onClick={() => void choose(key)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
          >
            {active === key && <Check size={14} aria-hidden />}
            {choices[key][0]}
          </Button>
        ))}
      </div>
      <p className="text-xs text-[var(--ink-soft)]">{choices[active][1]}</p>
      <p role="status" className="text-xs text-[var(--ink-soft)]">
        {status || 'Esta opción se guarda al elegirla.'}
      </p>
    </fieldset>
  );
}
