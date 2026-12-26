import { Button } from '../../components/ui/Controls';
import { Bookmark, Calendar, Check, EyeOff, FileText, Focus, Trash2 } from 'lucide-react';

interface MoreMenuItemsProps {
  forReread: boolean;
  focused: boolean;
  onEditDate: () => void;
  onToggleReread: () => void;
  onSaveAsThought?: () => void;
  onToggleFocus: () => void;
  onInsertPrivate: () => void;
  onDelete: () => void;
}

export function MoreMenuItems({
  forReread,
  focused,
  onEditDate,
  onToggleReread,
  onSaveAsThought,
  onToggleFocus,
  onInsertPrivate,
  onDelete,
}: MoreMenuItemsProps) {
  return (
    <div className="space-y-0.5">
      <Button
        type="button"
        onClick={onEditDate}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <Calendar className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
        <span>Cambiar fecha</span>
      </Button>

      <Button
        type="button"
        onClick={onToggleReread}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <span className="flex items-center gap-2.5">
          <Bookmark
            className={`h-3.5 w-3.5 ${forReread ? 'fill-current text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`}
          />
          <span>Para releer</span>
        </span>
        {forReread && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
      </Button>

      {onSaveAsThought && (
        <Button
          type="button"
          onClick={onSaveAsThought}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
        >
          <FileText className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
          <span>Guardar como escrito</span>
        </Button>
      )}

      <Button
        type="button"
        onClick={onToggleFocus}
        className="hidden lg:flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <Focus className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
        <span>{focused ? 'Mostrar historial' : 'Enfoque'}</span>
      </Button>

      <Button
        type="button"
        onClick={onInsertPrivate}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <EyeOff className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
        <span>Párrafo privado</span>
      </Button>

      <div className="my-1 border-t border-[var(--line)]" />

      <Button
        type="button"
        onClick={onDelete}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-3 sm:py-2 text-left text-xs text-[oklch(0.66_0.13_25)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>Eliminar</span>
      </Button>
    </div>
  );
}
