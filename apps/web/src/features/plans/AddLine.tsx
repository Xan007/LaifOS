import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Input, IconButton } from '../../components/ui/Controls';

export function AddLine({
  add,
  label = 'Añadir paso',
  autoFocus = false,
  onCancel,
}: {
  add: (text: string) => void;
  label?: string;
  autoFocus?: boolean;
  onCancel?: () => void;
}) {
  const [text, set] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  // Close cleanly when clicking outside if a cancel handler is provided.
  useEffect(() => {
    if (!onCancel) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (formRef.current && target && !formRef.current.contains(target)) {
        onCancel();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [onCancel]);

  const cancel = () => {
    set('');
    onCancel?.();
  };

  return (
    <form
      ref={formRef}
      className="pl-line flex items-center gap-1"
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
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            if (text.trim()) set('');
            else cancel();
          }
        }}
      />
      {(onCancel || text.trim()) && (
        <IconButton
          type="button"
          aria-label="Cancelar"
          title="Cancelar"
          onClick={cancel}
          className="shrink-0 text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <X size={15} />
        </IconButton>
      )}
    </form>
  );
}
