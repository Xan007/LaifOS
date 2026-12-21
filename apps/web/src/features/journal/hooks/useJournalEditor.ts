import { allowedImage, allowedLink } from '../../../lib/mediaSafety';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
  MediaRequest,
  SlashState,
  SlashCommandItem,
  useSlashCommands,
  CLOSED_SLASH,
} from './useSlashCommands';

export type { MediaRequest } from './useSlashCommands';

export function useJournalEditor(
  content: string,
  onChange: (html: string, doc: Record<string, unknown>) => void,
  setMediaModal: (request: MediaRequest) => void,
) {
  const [slash, setSlash] = useState<SlashState>(CLOSED_SLASH);
  const slashRef = useRef<SlashState>(CLOSED_SLASH);
  slashRef.current = slash;
  // Refs for slash command execution from handleKeyDown
  const runSlashIndexRef = useRef<(index: number) => void>(() => {});
  const filteredSlashItemsRef = useRef<SlashCommandItem[]>([]);

  const detectSlashMenu = useCallback((ed: ReturnType<typeof useEditor>) => {
    if (!ed) return;
    const { state, view } = ed;
    const { from, empty } = state.selection;
    if (!empty) {
      if (slashRef.current.open) setSlash(CLOSED_SLASH);
      return;
    }

    const $from = state.selection.$from;
    const parentText = $from.parent.textBetween(0, $from.parentOffset, '\n', '\0');
    const match = /(?:^|\s)\/([^\s/]{0,16})$/.exec(parentText);

    if (!match) {
      if (slashRef.current.open) setSlash(CLOSED_SLASH);
      return;
    }

    const query = match[1] ?? '';
    const slashCharOffset = $from.parentOffset - query.length - 1;
    const slashFrom = $from.start() + slashCharOffset;
    const slashTo = from;

    const coords = view.coordsAtPos(from);

    const viewport = window.visualViewport;
    const x = viewport?.offsetLeft ?? 0;
    const y = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    if (coords.bottom < y || coords.top > y + height) {
      setSlash(CLOSED_SLASH);
      return;
    }
    const left = Math.max(x + 10, Math.min(coords.left, x + width - 250));
    const below = y + height - coords.bottom - 16;
    const above = coords.top - y - 16;
    const up = below < 320 && above > below;
    const position = up ? { bottom: window.innerHeight - coords.top + 6 } : { top: coords.bottom + 6 };
    setSlash((prev) => ({
      open: true,
      range: { from: slashFrom, to: slashTo },
      query,
      originX: coords.left - left,
      coords: { ...position, left, maxHeight: Math.min(320, up ? above : below) },
      selectedIndex: prev.query === query ? prev.selectedIndex : 0,
    }));
  }, []);

  const editor = useEditor({
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({ link: false, underline: false, heading: { levels: [1, 2, 3] } }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextStyle,
      Color,
      Link.configure({ openOnClick: false, isAllowedUri: allowedLink }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.extend({
        parseHTML() {
          return [{ tag: 'img[src]', getAttrs: node =>
            allowedImage(node.getAttribute('src') ?? '') ? {} : false }];
        },
      }).configure({ allowBase64: true }),
      Placeholder.configure({
        placeholder: 'Escribe aquí... o pulsa / para insertar bloques.',
      }),
    ],
    content,
    editorProps: {
      handleKeyDown: (_view, event) => {
        if (event.isComposing || !slashRef.current.open) return false;
        const items = filteredSlashItemsRef.current;

        if (event.key === 'Escape') {
          event.preventDefault();
          setSlash(CLOSED_SLASH);
          return true;
        }
        if (!items.length) return false;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSlash((prev) => ({
            ...prev,
            selectedIndex: (prev.selectedIndex + 1) % items.length,
          }));
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlash((prev) => ({
            ...prev,
            selectedIndex: (prev.selectedIndex - 1 + items.length) % items.length,
          }));
          return true;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          if (items.length > 0) {
            runSlashIndexRef.current(Math.min(slashRef.current.selectedIndex, items.length - 1));
          } else {
            setSlash(CLOSED_SLASH);
          }
          return true;
        }
        return false;
      },
    },
    onBlur: () => setSlash(CLOSED_SLASH),
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();

      onChange(html, ed.getJSON());
      detectSlashMenu(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      detectSlashMenu(ed);
    },
  });
  // Reposition slash menu cleanly on scroll / resize
  useEffect(() => {
    if (!slash.open || !editor) return;
    const refresh = () => detectSlashMenu(editor);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    window.visualViewport?.addEventListener('resize', refresh);
    window.visualViewport?.addEventListener('scroll', refresh);
    const observer = new ResizeObserver(refresh);
    observer.observe(editor.view.dom);
    const canvas = editor.view.dom.closest('article');
    if (canvas) observer.observe(canvas);

    return () => {
      window.removeEventListener('scroll', refresh, true);
      window.removeEventListener('resize', refresh);
      window.visualViewport?.removeEventListener('resize', refresh);
      window.visualViewport?.removeEventListener('scroll', refresh);
      observer.disconnect();
    };
  }, [slash.open, editor, detectSlashMenu]);
  const slashCommands = useSlashCommands(editor, setMediaModal);
  const filteredSlashItems = useMemo(() => {
    const q = slash.query.trim().toLowerCase();
    if (!q) return slashCommands;
    return slashCommands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.includes(q)),
    );
  }, [slashCommands, slash.query]);

  filteredSlashItemsRef.current = filteredSlashItems;

  const executeSlashCommand = useCallback(
    (index: number) => {
      if (!editor) return;
      const item = filteredSlashItemsRef.current[index];
      const range = slashRef.current.range;
      if (!item) return;

      if (range) {
        editor.chain().focus().deleteRange(range).run();
      }
      setSlash(CLOSED_SLASH);
      item.run();
    },
    [editor],
  );

  runSlashIndexRef.current = executeSlashCommand;

  const slashMenu = { slash, setSlash, filteredSlashItems, executeSlashCommand };
  return { editor, slashMenu, closeSlash: () => setSlash(CLOSED_SLASH) };
}
