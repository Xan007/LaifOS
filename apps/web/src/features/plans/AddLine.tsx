import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Input, IconButton } from '../../components/ui/Controls';

export function AddLine({
  add,
  label = 'Añadir paso',
  autoFocus = false,
}: {
  add: (text: string) => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const [text, set] = useState('');
  return (
    <form
      className="pl-line flex items-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        add(text.trim());
        set('');
        e.currentTarget.querySelector('input')?.focus();
      }}
    >
      <IconButton type="submit" aria-label={label} disabled={!text.trim()}>
        <Plus size={16} />
      </IconButton>
      <Input
        autoFocus={autoFocus}
        maxLength={240}
        placeholder={label + '…'}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
    </form>
  );
}
