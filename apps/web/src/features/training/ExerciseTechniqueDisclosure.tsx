import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CalisthenicsExercise } from '@laifos/core';
import { timing } from '../../lib/motion';
import { getExerciseTechnique } from './exerciseTechniqueGuides';

export function ExerciseTechniqueDisclosure({
  exercise,
}: {
  exercise: Pick<CalisthenicsExercise, 'id' | 'name' | 'alias'>;
}) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const guide = getExerciseTechnique(exercise);

  useEffect(() => {
    setOpen(false);
  }, [exercise.id]);

  if (!guide) return null;

  return (
    <div className="border-t border-[var(--line)] pt-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex !min-h-8 !min-w-0 w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
      >
        <span>Cómo hacerlo bien</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-[var(--ink-faint)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <div className="space-y-2.5 pt-2.5 text-xs leading-relaxed text-[var(--ink-soft)]">
              <ol className="space-y-1.5">
                {guide.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-grid size-4 shrink-0 place-items-center rounded-full bg-[var(--bg-inset)] text-[10px] font-medium text-[var(--ink)]">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="border-t border-[var(--line)]/70 pt-2 text-[var(--ink-soft)]">
                <span className="font-medium text-[var(--ink)]">Fíjate en:</span> {guide.watchFor}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
