import { useEffect, useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { MediaPickerModal } from '../../components/ui/MediaPickerModal';
import { htmlToPlainText } from '../vault/hooks/useVaultJournal';
import { useJournalEditor, type MediaRequest } from './hooks/useJournalEditor';
import { JournalToolbar } from './JournalToolbar';
import { SlashMenu } from './SlashMenu';
import './journal.css';

export interface TiptapChangePayload {
  html: string;
  json: Record<string, unknown>;
  plainText: string;
}

const CLOSED_MEDIA: MediaRequest = { open: false, mode: 'inline-image' };

export function VaultTiptapBody({
  entryKey,
  initialHtml,
  showFormat = true,
  onChange,
}: {
  entryKey: string;
  initialHtml: string;
  showFormat?: boolean;
  onChange: (payload: TiptapChangePayload) => void;
}) {
  const [mediaModal, setMediaModal] = useState<MediaRequest>(CLOSED_MEDIA);

  const handleHtmlUpdate = (html: string) => {
    const doc = editor?.getJSON() ?? { type: 'doc', content: [] };
    onChange({
      html,
      json: { ...(doc as Record<string, unknown>), html },
      plainText: htmlToPlainText(html),
    });
  };

  const { editor, slashMenu, closeSlash } = useJournalEditor(
    initialHtml,
    handleHtmlUpdate,
    setMediaModal,
  );

  // Sync editor content cleanly when switching between entries.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (editor.getHTML() !== initialHtml) {
      editor.commands.setContent(initialHtml, { emitUpdate: false });
    }
    closeSlash();
  }, [entryKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      {editor && (
        <JournalToolbar
          editor={editor}
          showFormat={showFormat}
          setMediaModal={setMediaModal}
        />
      )}

      <article className="journal-canvas relative min-h-[260px] py-1">
        <EditorContent editor={editor} />
        <SlashMenu {...slashMenu} />
      </article>

      <MediaPickerModal
        open={mediaModal.open}
        mode={mediaModal.mode}
        defaultTab={mediaModal.defaultTab}
        onClose={() => setMediaModal((prev) => ({ ...prev, open: false }))}
        onSelect={(selection) => {
          if (!editor) return;
          if (mediaModal.mode === 'inline-gif' || mediaModal.mode === 'inline-image') {
            editor
              .chain()
              .focus()
              .setImage({ src: selection.url, alt: selection.label })
              .run();
          }
        }}
      />
    </div>
  );
}
