import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Input, IconButton } from '../../components/ui/Controls';
import { planLines } from './model';

export function AddLine({ add }: { add: (labels: string[]) => void }) {
  const [text, set] = useState('');
  const [error, setError] = useState(false);
  const clear = () => {
    set('');
    setError(false);
  };
  return (
    <form className="pl-line flex flex-wrap items-center gap-1"
      onSubmit={event => {
        event.preventDefault();
        if (!text.trim()) return;
        add([text.trim()]);
        clear();
        event.currentTarget.querySelector('input')?.focus();
      }}>
      <IconButton type="submit" aria-label="Añadir paso" disabled={!text.trim()}>
        <Plus size={17} />
      </IconButton>
      <Input className="flex-1" maxLength={240} placeholder="Añadir paso…" value={text}
        onChange={event => { set(event.target.value); setError(false); }}
        onPaste={event => {
          const raw = event.clipboardData.getData('text');
          if (!raw.includes('\n')) return;
          event.preventDefault();
          const field = event.currentTarget;
          const labels = planLines(text.slice(0, field.selectionStart ?? 0) + raw + text.slice(field.selectionEnd ?? 0));
          if (labels.some(label => label.length > 240)) return setError(true);
          if (!labels.length) return;
          add(labels);
          clear();
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            clear();
          }
        }} />
      {text && <IconButton aria-label="Cancelar" onClick={clear}><X size={15} /></IconButton>}
      {error && <small className="w-full" role="alert">Cada paso admite hasta 240 caracteres.</small>}
    </form>
  );
}
