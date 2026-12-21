import { Chip } from '../../components/ui/Controls';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DrawCheck } from '../../components/ui/Completion';
import { beats } from '../../lib/motion';
import { type Plan, type Step } from './model';

export function Substeps({ t, plan, update }: { t: Step; plan: Plan; update: (plan: Plan) => void }) {
  const reduced = useReducedMotion();
  return t.substeps?.map((a) => (
    <Chip
      key={a.id}
      className="pl-sub"
      aria-pressed={a.done}
      onClick={() =>
        update({
          ...plan,
          stages: plan.stages.map((s) => ({
            ...s,
            steps: s.steps.map((b) =>
              b === t
                ? {
                    ...b,
                    substeps: b.substeps?.map((c) => (c === a ? { ...c, done: !c.done } : c)),
                  }
                : b,
            ),
          })),
        })
      }
    >
      <span>
        <AnimatePresence initial={false}>
          {a.done && <motion.i className="block" initial={reduced ? false : { scale: .92 }}
            animate={{ scale: reduced ? 1 : [.92, 1.18, 1] }} transition={beats.tap}>
            <DrawCheck size={13}/>
          </motion.i>}
        </AnimatePresence>
      </span>
      {a.label}
    </Chip>
  ));
}
