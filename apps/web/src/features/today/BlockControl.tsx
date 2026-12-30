import { useEffect, useState } from 'react';
import { Check, MessageCircle, Pause, Play, Square, Timer } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button, IconButton } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { BlockPicker } from './BlockPicker';
import type { ShortBlock } from './useShortBlock';

function AskBlock({ timer }: { timer: ShortBlock }) {
  return <Button variant="quiet" className="inline-flex items-center gap-1.5" onClick={timer.suggest}>
    <MessageCircle size={15} />Idea con IA
  </Button>;
}

export function BlockResult({ timer }: { timer: ShortBlock }) {
  const reduced = useReducedMotion();
  const { block, task, busy, error } = timer;
  if (!block || !timer.done) return null;
  return <motion.section initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
    transition={timing.section} className="mx-auto w-full max-w-3xl px-2 py-2 text-sm">
    <div role="status">
      {task && <p className="truncate text-xs text-[var(--ink-soft)]">{task.text}</p>}
      <p className="font-medium">{task ? '¿Terminaste todo?' : 'Bloque listo. Ya puedes parar.'}</p>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-1">
      {task && <Button variant="primary" disabled={busy} className="inline-flex min-h-10 items-center gap-1"
        onClick={timer.complete}><Check size={15} />Sí, listo</Button>}
      <Button variant="quiet" disabled={busy} onClick={timer.dismiss}>{task ? 'Queda algo' : 'Cerrar'}</Button>
      {task && <AskBlock timer={timer} />}
    </div>
    {error && <p role="alert">{error}</p>}
  </motion.section>;
}

export function BlockControl({ timer }: { timer: ShortBlock }) {
  const [open, show] = useState(false);
  const [now, tick] = useState(Date.now);
  const { block, done, toggle, stop, task } = timer;
  useEffect(() => {
    if (block) show(false);
    if (!block?.end || block.paused !== undefined) return;
    tick(Date.now());
    const id = window.setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, [block]);
  if (done) return <BlockResult timer={timer} />;
  if (block) {
    const left = Math.min(block.minutes * 60, Math.max(0, Math.ceil((block.paused ?? block.end - now) / 1000)));
    return <div className="w-full px-2 py-2 text-sm">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={timer.expand}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left hover:opacity-80"
        >
          <Timer size={16} className="shrink-0 text-[var(--accent)]" />
          <span className="min-w-0 flex-1 truncate">{task?.text || block.title || 'Bloque corto'}</span>
          <span role="timer" className="shrink-0 font-medium tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
        </button>
        <IconButton variant="close" aria-label={block.paused ? 'Seguir' : 'Pausar'} onClick={toggle}>
          {block.paused ? <Play size={16} /> : <Pause size={16} />}
        </IconButton>
        <IconButton variant="close" aria-label="Parar" onClick={stop}><Square size={15} /></IconButton>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <div className="h-full origin-left rounded-full bg-[var(--accent)] motion-safe:transition-transform"
          style={{ transform: 'scaleX(' + left / (block.minutes * 60) + ')' }} />
      </div>
    </div>;
  }
  const recent = timer.tasks.find(item => item.blockMinutes);
  return <>
    <Button variant="quiet" className="inline-flex items-center gap-1.5" onClick={() => show(true)}><Timer size={15} />Bloque corto</Button>
    {recent && <Button variant="quiet" className="order-last flex w-full min-w-0 items-center gap-2 text-left"
      disabled={timer.busy} onClick={() => timer.start(recent.blockMinutes ?? 5, recent)}>
      <Play size={13} /><span className="truncate">{recent.completedAt && recent.updatedAt === recent.completedAt ? 'Repetir' : 'Retomar'} {recent.text}</span>
      <span className="ml-auto shrink-0">{recent.blockMinutes} min</span>
    </Button>}
    {!open && timer.error && <p role="alert">{timer.error}</p>}
    {open && <BlockPicker timer={timer} close={() => show(false)} />}
  </>;
}
