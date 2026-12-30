import { useEffect, useRef, useId, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button, Input } from '../../components/ui/Controls';
import { planLines, stage, type Plan } from './model';
import { paper } from './paper';

export function NewPlan({ initial, save, close }: {
  initial: Plan;
  save: (plan: Plan) => Promise<boolean>;
  close: () => void;
}) {
  const titleInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => titleInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  const formId = useId();
  const [title, setTitle] = useState('');
  const [lines, setLines] = useState(['']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const rows = useRef<(HTMLInputElement | null)[]>([]);
  const steps = lines.map(line => line.trim()).filter(Boolean);
  const tooLong = steps.some(line => line.length > 240);

  function replace(index: number, values: string[], focus?: number) {
    const next = lines.slice();
    next.splice(index, 1, ...values);
    if (next.at(-1)?.trim() || !next.length) next.push('');
    setLines(next);
    if (focus !== undefined) requestAnimationFrame(() => rows.current[focus]?.focus());
  }

  async function submit() {
    if (!title.trim() || saving || tooLong) return;
    setSaving(true);
    const saved = await save({
      ...initial, title: title.trim(), stages: steps.length ? [stage('Pasos', ...steps)] : [],
    }).catch(() => false);
    if (!saved) {
      setSaving(false);
      setError(true);
    }
  }

  return (
    <BottomSheet title="Nuevo plan" close={() => { if (!saving) close(); }}
      footer={(
        <div className="app-sheet-actions">
          <Button type="submit" form={formId} variant="primary" disabled={saving || tooLong || !title.trim()}>
            {saving ? 'Guardando…' : 'Crear plan'}
          </Button>
        </div>
      )}
    >
      <form id={formId} onSubmit={event => { event.preventDefault(); void submit(); }}>
        <fieldset disabled={saving} className="pl-paper pl-draft my-3 min-w-0" style={paper(initial)}>
          <Input ref={titleInput} aria-label="Nombre del plan" placeholder="Nombre del plan" maxLength={280}
            value={title} onChange={event => setTitle(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              rows.current[0]?.focus();
            }} />
          {lines.map((line, index) => (
            <label key={index} className="pl-draft-line">
              <span aria-hidden className="pl-box" />
              <Input ref={node => { rows.current[index] = node; }} value={line}
                aria-label={'Paso ' + (index + 1)} aria-invalid={line.trim().length > 240}
                placeholder={index === 0 ? 'Primer paso' : 'Otro paso'}
                enterKeyHint={line.trim() ? 'next' : 'done'}
                onChange={event => replace(index, [event.target.value])}
                onPaste={event => {
                  const raw = event.clipboardData.getData('text');
                  if (!raw.includes('\n')) return;
                  event.preventDefault();
                  const field = event.currentTarget;
                  const text = line.slice(0, field.selectionStart ?? 0) + raw + line.slice(field.selectionEnd ?? 0);
                  const values = planLines(text);
                  if (values.length) replace(index, values, index + values.length - 1);
                }}
                onKeyDown={event => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === 'Backspace' && !line && index > 0) {
                    event.preventDefault();
                    replace(index, [], index - 1);
                  } else if (event.key === 'Enter' && index < lines.length - 1) {
                    event.preventDefault();
                    rows.current[index + 1]?.focus();
                  }
                }} />
            </label>
          ))}
        </fieldset>
        {tooLong && <p role="alert">Cada paso admite hasta 240 caracteres.</p>}
        {error && <p role="alert">No se pudo guardar. Intenta de nuevo.</p>}
      </form>
    </BottomSheet>
  );
}
