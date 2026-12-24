import { useEffect, useMemo } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import { allowedImage, allowedLink } from '../../../lib/mediaSafety';
import { thoughtBodyToHtml } from './thoughtContent';

export function ThoughtBodyReader({ body }: { body: string }) {
  const html = useMemo(() => thoughtBodyToHtml(body), [body]);

  const editor = useEditor({
    editable: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({ link: false, underline: false, heading: { levels: [1, 2, 3] } }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextStyle,
      Color,
      Link.configure({ openOnClick: true, isAllowedUri: allowedLink }),
      TaskList,
      TaskItem.configure({ nested: false }),
      Image.extend({
        parseHTML() {
          return [{ tag: 'img[src]', getAttrs: (node) => (allowedImage(node.getAttribute('src') ?? '') ? {} : false) }];
        },
      }).configure({ allowBase64: true }),
    ],
    content: html,
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (editor.getHTML() !== html) {
      editor.commands.setContent(html, { emitUpdate: false });
    }
  }, [editor, html]);

  return (
    <div className="journal min-w-0 text-[16px] leading-[1.72] text-[var(--ink)]">
      <EditorContent editor={editor} />
    </div>
  );
}
