import { useMemo } from 'react';
import type { useEditor } from '@tiptap/react';
import {
  CheckSquare,
  Heading1,
  Heading2,
  Image as ImageIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  SmilePlus,
} from 'lucide-react';
import { type MediaPickerMode, type MediaPickerTab } from '../../../components/ui/MediaPickerModal';

export type MediaRequest = { open: boolean; mode: MediaPickerMode; defaultTab?: MediaPickerTab };
export interface SlashState {
  open: boolean;
  range: { from: number; to: number } | null;
  query: string;
  originX?: number;
  coords: { top?: number; bottom?: number; left: number; maxHeight?: number };
  selectedIndex: number;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  hint: string;
  keywords: string[];
  icon: typeof Heading1;
  run: () => void;
}

export const CLOSED_SLASH: SlashState = {
  open: false,
  range: null,
  query: '',
  coords: { top: 0, left: 0 },
  selectedIndex: 0,
};

export function useSlashCommands(
  editor: ReturnType<typeof useEditor>,
  setMediaModal: (request: MediaRequest) => void,
) {
  const slashCommands: SlashCommandItem[] = useMemo(() => {
    if (!editor) return [];
    return [
      {
        id: 'h1',
        label: 'Título H1',
        hint: 'Sección grande',
        keywords: ['titulo', 'h1', 'heading', 'encabezado'],
        icon: Heading1,
        run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: 'h2',
        label: 'Título H2',
        hint: 'Subtítulo o pregunta',
        keywords: ['subtitulo', 'h2', 'pregunta', 'heading'],
        icon: Heading2,
        run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'bullet',
        label: 'Lista',
        hint: 'Viñetas simples',
        keywords: ['lista', 'viñetas', 'bullet', 'puntos'],
        icon: List,
        run: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        id: 'ordered',
        label: 'Numerada',
        hint: 'Lista en orden',
        keywords: ['numerada', 'orden', 'numeros', 'ordered'],
        icon: ListOrdered,
        run: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        id: 'task',
        label: 'Casillas',
        hint: 'Checklist táctil',
        keywords: ['casillas', 'todo', 'check', 'pendiente'],
        icon: CheckSquare,
        run: () => editor.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'quote',
        label: 'Cita',
        hint: 'Frase destacada',
        keywords: ['cita', 'quote', 'nota'],
        icon: Quote,
        run: () => editor.chain().focus().toggleBlockquote().run(),
      },
      {
        id: 'divider',
        label: 'Divisor',
        hint: 'Línea sutil de 1px',
        keywords: ['divisor', 'linea', 'hr', 'separador'],
        icon: Minus,
        run: () => editor.chain().focus().setHorizontalRule().run(),
      },
      {
        id: 'image',
        label: 'Imagen',
        hint: 'Unsplash o archivo local',
        keywords: ['imagen', 'foto', 'unsplash', 'subir'],
        icon: ImageIcon,
        run: () =>
          setMediaModal({
            open: true,
            mode: 'inline-image',
            defaultTab: 'unsplash',
          }),
      },
      {
        id: 'gif',
        label: 'GIF / Sticker',
        hint: 'Buscar en Klipy o subir',
        keywords: ['gif', 'sticker', 'klipy', 'animado'],
        icon: SmilePlus,
        run: () =>
          setMediaModal({
            open: true,
            mode: 'inline-gif',
            defaultTab: 'klipy',
          }),
      },
    ];
  }, [editor, setMediaModal]);
  return slashCommands;
}
