import { Input, Button, IconButton } from '../../components/ui/Controls';
import { toolBtn } from './toolButton';
import { useState } from 'react';
import { BubbleMenu } from '@tiptap/react/menus';
import { Bold, Code, Italic, Link2, Strikethrough, Underline as UnderlineIcon, X } from 'lucide-react';
import type { Editor } from '@tiptap/react';

const bubbleOptions = { placement: 'top', shift: { padding: 10 }, flip: true, offset: 8 } as const;
export function SelectionMenu({ editor, colors }: { editor: Editor; colors: React.ReactNode }) {
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const handleApplyLink = () => {
    if (!editor) return;
    const trimmed = linkDraft.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    setShowLinkInput(false);
    setLinkDraft('');
  };

  return (
    <>
      {editor && (
        <BubbleMenu
          editor={editor}
          updateDelay={60}
          options={bubbleOptions}
          className="journal-bubble z-40 flex w-max max-w-[calc(100vw-2rem)] flex-wrap justify-center items-center gap-0.5 rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-1"
        >
          {showLinkInput ? (
            <div className="flex items-center gap-1 px-1.5 py-0.5">
              <Input
                type="text"
                value={linkDraft}
                onChange={(e) => setLinkDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyLink();
                  }
                  if (e.key === 'Escape') {
                    setShowLinkInput(false);
                  }
                }}
                aria-label="Dirección del enlace"
                placeholder="Dirección del enlace"
                autoFocus
                className="w-40 rounded-lg bg-transparent text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
              <Button
                type="button"
                onClick={handleApplyLink}
                className="cursor-pointer rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-ink)]"
              >
                Ok
              </Button>
              <IconButton
                type="button"
                onClick={() => setShowLinkInput(false)}
                aria-label="Cancelar enlace"
                variant="compact"
              >
                <X className="h-3 w-3" />
              </IconButton>
            </div>
          ) : (
            <>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={toolBtn(editor.isActive('bold'))}
                aria-label="Negrita"
              >
                <Bold className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={toolBtn(editor.isActive('italic'))}
                aria-label="Cursiva"
              >
                <Italic className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={toolBtn(editor.isActive('underline'))}
                aria-label="Subrayado"
              >
                <UnderlineIcon className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleStrike().run()}
                className={toolBtn(editor.isActive('strike'))}
                aria-label="Tachado"
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => editor.chain().focus().toggleCode().run()}
                className={toolBtn(editor.isActive('code'))}
                aria-label="Código"
              >
                <Code className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                type="button"
                onClick={() => {
                  const prev = (editor.getAttributes('link').href as string | undefined) ?? '';
                  setLinkDraft(prev);
                  setShowLinkInput(true);
                }}
                className={toolBtn(editor.isActive('link'))}
                aria-label="Enlace"
              >
                <Link2 className="h-3.5 w-3.5" />
              </IconButton>

              {colors}
            </>
          )}
        </BubbleMenu>
      )}
    </>
  );
}
