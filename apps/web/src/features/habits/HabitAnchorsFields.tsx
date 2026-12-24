import { Plus, X } from 'lucide-react';
import { Button, IconButton, Input } from '../../components/ui/Controls';

interface Props {
  whyWant: string[];
  whyAvoid: string[];
  onChangeWant: (next: string[]) => void;
  onChangeAvoid: (next: string[]) => void;
}

const inputClass =
  'h-11 w-full min-w-0 rounded-xl bg-[var(--bg-inset)] px-3 text-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';

function AnchorList({
  label,
  placeholder,
  values,
  onChange,
}: {
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const rows = values.length > 0 ? values : [''];

  function updateAt(index: number, value: string) {
    const next = [...rows];
    next[index] = value;
    onChange(next);
  }

  function removeAt(index: number) {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : ['']);
  }

  function addRow() {
    if (rows.length >= 3) return;
    onChange([...rows, '']);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink)]">{label}</span>
        {rows.length < 3 && (
          <Button
            type="button"
            onClick={addRow}
            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <Plus size={13} aria-hidden="true" />
            <span>Agregar otra</span>
          </Button>
        )}
      </div>
      <div className="space-y-2">
        {rows.map((value, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <Input
              aria-label={index === 0 ? label : `${label} ${index + 1}`}
              maxLength={160}
              className={inputClass}
              value={value}
              onChange={(event) => updateAt(index, event.target.value)}
              placeholder={placeholder}
            />
            {rows.length > 1 && (
              <IconButton
                type="button"
                aria-label={`Quitar línea ${index + 1} de ${label}`}
                onClick={() => removeAt(index)}
                className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X size={14} aria-hidden="true" />
              </IconButton>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function HabitAnchorsFields({
  whyWant,
  whyAvoid,
  onChangeWant,
  onChangeAvoid,
}: Props) {
  return (
    <div className="space-y-3">
      <AnchorList
        label="Lo que sí quiero"
        placeholder="Ej. Sentirme más fuerte y despejar la mente"
        values={whyWant}
        onChange={onChangeWant}
      />
      <AnchorList
        label="Lo que ya no quiero"
        placeholder="Ej. Quedarme en el PC inventando excusas y acostarme frustrado"
        values={whyAvoid}
        onChange={onChangeAvoid}
      />
    </div>
  );
}
