import { useState } from 'react';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';

const MAX_KEYS = 50;

export function MultiKeyField({
  idPrefix,
  label,
  keys,
  onChange,
  placeholder,
}: {
  idPrefix: string;
  label: string;
  keys: readonly string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const rows = keys.length > 0 ? [...keys] : [''];
  const [visible, setVisible] = useState<Record<number, boolean>>({});

  function updateAt(index: number, value: string) {
    const next = [...rows];
    next[index] = value;
    onChange(next);
  }

  function addKey() {
    if (rows.length >= MAX_KEYS) return;
    onChange([...rows, '']);
  }

  function removeAt(index: number) {
    if (rows.length <= 1) {
      onChange(['']);
      return;
    }
    const next = rows.filter((_, i) => i !== index);
    onChange(next);
  }

  const filledCount = rows.filter((k) => k.trim()).length;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={`${idPrefix}-0`} className="block text-xs font-medium text-[var(--ink-soft)]">
          {label}
        </label>
        {filledCount > 1 && (
          <span className="text-[11px] text-[var(--ink-faint)] tabular-nums">
            {filledCount} llaves (rotación automática)
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {rows.map((value, idx) => {
          const shown = Boolean(visible[idx]);
          return (
            <div key={idx} className="flex items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <input
                  id={`${idPrefix}-${idx}`}
                  type={shown ? 'text' : 'password'}
                  value={value}
                  onChange={(e) => updateAt(idx, e.target.value)}
                  placeholder={idx === 0 ? placeholder : `Llave ${idx + 1} (respaldo)`}
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={rows.length > 1 ? `${label} ${idx + 1}` : label}
                  className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] pl-3 pr-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                />
                <IconButton
                  type="button"
                  onClick={() => setVisible((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  aria-label={shown ? 'Ocultar llave' : 'Mostrar llave'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[var(--ink-faint)] transition-colors hover:text-[var(--ink)]"
                >
                  {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </IconButton>
              </div>
              {rows.length > 1 && (
                <IconButton
                  type="button"
                  aria-label={`Quitar llave ${idx + 1}`}
                  onClick={() => removeAt(idx)}
                  className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
                  <Trash2 className="size-3.5" />
                </IconButton>
              )}
            </div>
          );
        })}
      </div>

      {rows.length < MAX_KEYS && (
        <button
          type="button"
          onClick={addKey}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
        >
          <Plus className="size-3.5" />
          Añadir otra llave
        </button>
      )}
    </div>
  );
}
