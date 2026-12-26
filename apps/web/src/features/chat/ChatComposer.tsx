import { useState, useRef, useEffect, type FormEvent, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Square, Paperclip } from 'lucide-react';
import { timing } from '../../lib/motion';

export function ChatComposer({
  inputRef,
  value,
  onChange,
  onSubmit,
  generating,
  onStop,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  onSubmit: (e?: FormEvent) => void;
  generating: boolean;
  onStop: () => void;
}) {
  useEffect(() => {
    const el = inputRef.current;
    if (!el || (typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content'))) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
  }, [value, inputRef]);

  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const canSend = Boolean(value.trim());

  return (
    <>{error && <p role="alert" className="py-1 text-sm">{error}</p>}
    <form className="chat-composer" onSubmit={onSubmit}>
      <input hidden ref={file} type="file" accept=".txt,.md,text/plain,text/markdown" onChange={async e => {
        const selected = e.target.files?.[0];
        e.target.value = '';
        if (!selected) return;
        setError('');
        if (selected.size > 32000) { setError('Elige un texto de hasta 32 KB.'); return; }
        try {
          const text = await selected.text();
          const el = inputRef.current;
          if (el && el.value === value) {
            onChange(value + (value ? '\n' : '') + text);
            el.focus();
          }
        } catch { setError('No se pudo leer el archivo.'); }
      }}/>
      <button type="button" aria-label="Adjuntar texto" title="Añadir texto de un archivo .txt o .md" onClick={() => file.current?.click()}>
        <Paperclip size={18}/>
      </button>
      <textarea
        ref={inputRef}
        rows={1}
        enterKeyHint="send"
        aria-label="Mensaje para el chat"
        value={value}
        placeholder="Escribe un mensaje…"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      <button
        type={generating ? 'button' : 'submit'}
        className="chat-send"
        aria-label={generating ? 'Detener respuesta' : 'Enviar mensaje'}
        title={generating ? 'Detener' : 'Enviar'}
        disabled={!generating && !canSend}
        onClick={generating ? onStop : undefined}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {generating ? (
            <motion.span
              key="stop"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={timing.quick}
              className="grid place-items-center"
            >
              <Square size={12} fill="currentColor" />
            </motion.span>
          ) : (
            <motion.span
              key="send"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={timing.quick}
              className="grid place-items-center"
            >
              <ArrowUp size={18} strokeWidth={2.25} />
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    </form></>
  );
}
