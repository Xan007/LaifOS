import { Bloom, DrawCheck } from '../../components/ui/Completion';
import { beats, timing, springs } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { TaskSchedule } from './TaskSchedule';
import { describe } from '../schedule/calendar';
import { Menu } from '@base-ui/react/menu';
import { useState, type ReactNode } from 'react';
import { motion, useIsPresent, usePresenceData, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Ellipsis, Pencil, StickyNote, Trash2, Undo2 } from 'lucide-react';
import type { TodoBucket, TodoItem } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { buckets, dates, type PendingState } from './hooks/usePending';
import { subjectHue } from '../university/campusSchedule';
import { TodoEditSheet } from './TodoEditSheet';

function Options({ label, trigger, children }: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="todo-trigger" aria-label={label}>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="todo-popup">{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function BucketPicker({ value, assign, task }: {
  value: TodoBucket;
  assign: (bucket: TodoBucket) => void;
  task?: string;
}) {
  return (
    <Options
      label={(task ? 'Mover ' + task : 'Horizonte del nuevo pendiente') + ', ' + buckets[value]}
      trigger={<>{buckets[value]} <ChevronDown size={13} /></>}
    >
      {dates.map(key => (
        <Menu.Item key={key} onClick={() => assign(key)}>
          {buckets[key]} {value === key && <Check size={15} />}
        </Menu.Item>
      ))}
    </Options>
  );
}

type RowProps = { item: TodoItem; state: PendingState };

const date = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });

export function PendingRow({ item, state }: RowProps) {
  const [editing, edit] = useState(false);
  const [saving, setSaving] = useState(false);
  const reduced = useReducedMotion();
  const present = useIsPresent();
  const completedId: unknown = usePresenceData();
  const preview = item.done && state.view === 'upcoming';
  const finishing = !item.done && !present && (saving || completedId === item.id);
  const checked = (item.done && !preview) || finishing;
  return (
    <>
      <motion.li
        layout="position"
        initial={{ opacity: 0, y: reduced ? 0 : 5 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: reduced ? 0 : -4,
          transition: { ...timing.leave, delay: reduced ? 0 : timing.reveal.duration } }}
        transition={{ ...timing.quick, layout: springs.gentle }}
        inert={!present}
      >
        <div className="todo-row">
          {!preview && <IconButton
            className="todo-check"
            aria-label={(item.done ? 'Restaurar ' : 'Completar ') + item.text}
            disabled={saving}
            onClick={async () => {
              if (!item.done) {
                playCheckSoft();
                triggerHaptic('light');
              }
              setSaving(true);
              try { await state.complete(item); }
              finally { setSaving(false); }
            }}
          >
            {item.done ? <Undo2 size={17} /> : (
              <motion.span className="relative" data-checked={checked}
                animate={{ scale: finishing && !reduced ? [.94, 1.16, 1] : 1 }} transition={beats.tap}>
                {checked && <DrawCheck/>}
                {finishing && <Bloom color="var(--accent)"/>}
              </motion.span>
            )}
          </IconButton>}
          <Button className="todo-text" onClick={() => edit(true)} aria-label={'Editar ' + item.text}>
            <span className="relative">
              <span className={checked ? 'opacity-60' : ''}>{item.text}</span>
              {checked && <motion.span aria-hidden className="absolute inset-0 text-transparent line-through decoration-[var(--ink-soft)]"
                initial={finishing && !reduced ? { clipPath: 'inset(0 100% 0 0)' } : false}
                animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={timing.reveal}>
                {item.text}
              </motion.span>}
            </span>
            {item.course && (
              <small className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: `oklch(0.68 0.14 ${subjectHue(item.course)})` }}
                />
                <span className="truncate">{item.course}</span>
              </small>
            )}
            {item.note && <small>{item.note}</small>}
            {item.timing && <small>{describe(item.timing, item.completions ?? [], state.today)}</small>}
          </Button>
          <div className="todo-when">
            <TaskSchedule label={item.text} value={item.timing} history={item.completions}
              change={timing => void state.change(item, { timing, done: item.done && !!timing?.repeat })} />
            {item.done && !preview ? (
              <time className="text-xs text-[var(--ink-soft)]" dateTime={item.completedAt ?? item.updatedAt}>
                {date.format(new Date(item.completedAt ?? item.updatedAt))}
              </time>
            ) : !item.timing && (
              <BucketPicker value={item.bucket} task={item.text} assign={bucket => void state.change(item, { bucket })} />
            )}
          </div>
          <Options trigger={<Ellipsis size={17} />} label={'Opciones de ' + item.text}>
            <Menu.Item onClick={() => edit(true)}>
              <Pencil size={15} /> Editar
            </Menu.Item>
            {!item.done && (
              <Menu.Item onClick={() => void state.convert(item)}>
                <StickyNote size={16} /> Convertir en Plan
              </Menu.Item>
            )}
            <Menu.Item onClick={() => void state.remove(item)}><Trash2 size={16} /> Eliminar</Menu.Item>
          </Options>
        </div>
      </motion.li>
      {editing && (
        <TodoEditSheet
          item={item}
          courses={state.courses}
          onClose={() => edit(false)}
          onSave={(patch) => state.change(item, patch)}
          onDelete={() => state.remove(item)}
          onConvert={!item.done ? () => state.convert(item) : undefined}
        />
      )}
    </>
  );
}
