import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bloom } from '../../components/ui/Completion';
import { beats } from '../../lib/motion';
import { Leaf, Minus, Plus, Undo2 } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { dayKey, type Habit, type RecordAction } from './habits';
import { color, leafFor } from './leaves';

interface Props {
  habit: Habit;
  date?: string;
  compact?: boolean;
  record: (action: RecordAction) => void;
}

export function LeafActions({ habit, date = dayKey(), compact, record }: Props) {
  const reduce = useReducedMotion();
  const marks = habit.log[date] ?? [];
  const leaf = leafFor(marks);
  const negative = marks.filter(m => m === 'neg').length;
  const button = 'flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full text-xs font-semibold ';
  const label = leaf === 'full' ? 'Hoja completa' : 'Hoja mínima';
  return <>
    <AnimatePresence initial={false}>
      {leaf ? (
        <div key="earned" className="flex flex-wrap items-center justify-center gap-1.5">
          <Button className={button + 'px-3 text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]'}
            onClick={() => record('undo')} aria-label={`Deshacer ${label.toLowerCase()} de ${habit.label}`}>
            <motion.span className="relative grid size-5 place-items-center"
              initial={reduce ? false : { scale: .92, rotate: -18 }}
              animate={reduce ? {} : { scale: [.92, 1.24, 1], rotate: [-18, 8, 0] }}
              transition={beats.tap}>
              <Leaf size={18} fill={color(habit, leaf)} color={color(habit, leaf)} />
              {compact && <Bloom color={color(habit, leaf)}/>}
            </motion.span>
            {!compact && <>{label} <span className="ml-1 font-normal">Quitar</span></>}
            <Undo2 size={14}/>
          </Button>
          {!compact && (
            <Button
              className={button + 'bg-[var(--bg-inset)] px-3 text-[var(--ink-soft)] hover:text-[var(--ink)]'}
              aria-label={`Cambiar a hoja ${leaf === 'full' ? 'mínima' : 'completa'} de ${habit.label}`}
              onClick={() => record(leaf === 'full' ? 'minimal' : 'pos')}
            >
              <Leaf size={14} color={color(habit, leaf === 'full' ? 'minimal' : 'full')} fill={color(habit, leaf === 'full' ? 'minimal' : 'full')} />
              <span>Cambiar a {leaf === 'full' ? 'mínima' : 'completa'}</span>
            </Button>
          )}
        </div>
      ) : <>
        <Button className={button + (compact ? 'bg-[var(--bg-inset)] text-[var(--accent)]' :
          'bg-[var(--accent)] px-4 text-[var(--accent-ink)]')}
          title={habit.successDefinition || habit.positiveLabel || 'Hoja completa'}
          aria-label={`Hoja completa de ${habit.label}`} onClick={() => record('pos')}>
          <Plus size={16}/>{!compact && 'Hoja completa'}
        </Button>
        <Button className={button + (compact ? '' : 'bg-[var(--bg-inset)] px-4')}
          aria-label={`Hoja mínima de ${habit.label}`} title={habit.minimalDefinition || 'Hoja mínima'}
          onClick={() => record('minimal')}>
          {compact ? <Leaf size={16} color={color(habit, 'minimal')} fill={color(habit, 'minimal')}/> :
            <><Plus size={16}/>Hoja mínima</>}
        </Button>
      </>}
    </AnimatePresence>
    {habit.kind !== 'positive' && <>
      <Button key="earned" className={button + 'px-2 text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]'}
        aria-label={`Anotar tropiezo de ${habit.label}`} onClick={() => record('neg')}>
        <Minus size={16}/>{!compact && (habit.negativeLabel || 'Tropiezo')}{negative || ''}
      </Button>
      {!!negative && <Button className={button} aria-label="Deshacer tropiezo" onClick={() => record('undoNegative')}>
        <Undo2 size={14}/>
      </Button>}
    </>}
  </>;
}
