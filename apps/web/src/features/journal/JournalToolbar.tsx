import { timing } from '../../lib/motion';
import { IconButton } from '../../components/ui/Controls';
import { memo } from 'react';
import { toolBtn } from './toolButton';
import { SelectionMenu } from './SelectionMenu';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bold,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Quote,
  SmilePlus,
  Strikethrough,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { JOURNAL_TEXT_COLORS } from './journal';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import type { MediaRequest } from './hooks/useJournalEditor';

export const JournalToolbar = memo(function JournalToolbar({
  editor,
  showFormat,
  setMediaModal,
}: {
  editor: Editor;
  showFormat: boolean;
  setMediaModal: (request: MediaRequest) => void;
}) {
  useEditorState({
    editor,
    selector: ({ editor }) => [
      editor.isActive('heading', { level: 1 }),
      editor.isActive('heading', { level: 2 }),
      ...[
        'bold',
        'italic',
        'underline',
        'strike',
        'highlight',
        'code',
        'bulletList',
        'orderedList',
        'taskList',
        'blockquote',
        'link',
      ].map((mark) => editor.isActive(mark)),
    ],
  });
  const colors = (
    <div className="flex items-center gap-1">
      {JOURNAL_TEXT_COLORS.map((color) => (
        <IconButton
          key={color.label}
          type="button"
          title={color.label}
          className="grid size-9 sm:size-7 cursor-pointer place-items-center rounded-full"
          aria-label={`Color ${color.label}`}
          onClick={() =>
            color.label === 'Base'
              ? editor.chain().focus().unsetColor().run()
              : editor.chain().focus().setColor(color.value).run()
          }
        >
          <span className="size-4 rounded-full" style={{ backgroundColor: color.swatch }} />
        </IconButton>
      ))}
    </div>
  );
  return (
    <>
      <AnimatePresence initial={false}>
        {showFormat && editor && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-[var(--line)] pb-2.5 pt-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&>*]:shrink-0">
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={toolBtn(editor.isActive('heading', { level: 1 }))}
                aria-label="H1"
              >
                <Heading1 className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={toolBtn(editor.isActive('heading', { level: 2 }))}
                aria-label="H2"
              >
                <Heading2 className="h-4 w-4" />
              </IconButton>
              <span className="hidden sm:block mx-1 h-4 w-px bg-[var(--line)]" aria-hidden="true" />
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={toolBtn(editor.isActive('bold'))}
                aria-label="Negrita"
              >
                <Bold className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={toolBtn(editor.isActive('italic'))}
                aria-label="Cursiva"
              >
                <Italic className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={toolBtn(editor.isActive('underline'))}
                aria-label="Subrayado"
              >
                <UnderlineIcon className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleStrike().run()}
                className={toolBtn(editor.isActive('strike'))}
                aria-label="Tachado"
              >
                <Strikethrough className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleHighlight().run()}
                className={toolBtn(editor.isActive('highlight'))}
                aria-label="Resaltar"
              >
                <Highlighter className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleCode().run()}
                className={toolBtn(editor.isActive('code'))}
                aria-label="Código"
              >
                <Code className="h-4 w-4" />
              </IconButton>
              <span className="hidden sm:block mx-1 h-4 w-px bg-[var(--line)]" aria-hidden="true" />
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={toolBtn(editor.isActive('bulletList'))}
                aria-label="Lista"
              >
                <List className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={toolBtn(editor.isActive('orderedList'))}
                aria-label="Numerada"
              >
                <ListOrdered className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                className={toolBtn(editor.isActive('taskList'))}
                aria-label="Casillas"
              >
                <CheckSquare className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={toolBtn(editor.isActive('blockquote'))}
                aria-label="Cita"
              >
                <Quote className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => setMediaModal({ open: true, mode: 'inline-image', defaultTab: 'unsplash' })}
                className={toolBtn(false)}
                aria-label="Insertar imagen"
                title="Insertar imagen"
              >
                <ImageIcon className="h-4 w-4" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => setMediaModal({ open: true, mode: 'inline-gif', defaultTab: 'klipy' })}
                className={toolBtn(false)}
                aria-label="Insertar GIF o sticker"
                title="Insertar GIF o sticker"
              >
                <SmilePlus className="h-4 w-4" />
              </IconButton>
              <span className="hidden sm:block mx-1 h-4 w-px bg-[var(--line)]" aria-hidden="true" />

              {colors}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <SelectionMenu {...{ editor, colors }} />
    </>
  );
});
