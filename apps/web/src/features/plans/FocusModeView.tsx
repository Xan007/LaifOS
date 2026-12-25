import { lazy, Suspense } from 'react';
import { Bloom } from '../../components/ui/Completion';
import { Button } from '../../components/ui/Controls';
import { Substeps } from './Substeps';
import { springs, timing } from '../../lib/motion';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { quick, type Step } from './model';
import { Mark } from './Tools';
import { Clock } from './Clock';
import { type usePlans } from './hooks/usePlans';

const LazyPainter = lazy(() => import('./Painter').then((m) => ({ default: m.Painter })));

export function FocusModeView({ state, focused }: { state: ReturnType<typeof usePlans>; focused: Step }) {
  useImmersiveMode(true, 'plans-focus-mode');
  const { stamp, zoom, plan, steps, update, fill, nextStep, index } = state;
  return (
    <motion.section
      key={focused.id}
      transition={{ ...springs.gentle, opacity: timing.quick }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="pl-focus mx-auto max-w-lg"
    >
      <header className="flex justify-between items-center gap-3">
        <Button className="shrink-0" onClick={() => zoom(undefined)}>
          <ArrowLeft size={15} />
          Volver al plan
        </Button>
        <small className="text-right">
          {plan.title} / Paso {index + 1} de {steps.length}
        </small>
      </header>
      <div className="pl-task">
        <motion.h1
          layout="position"
          layoutId={`plan-label-${focused.id}`}
          className="text-center font-semibold tracking-tight text-balance"
        >
          {focused.label}
        </motion.h1>
        {!focused.art && (
          <>
            <div className="pl-subs">
              <Substeps t={focused} {...{ plan, update }} />
            </div>
            <Clock />
          </>
        )}
        {focused.art && (
          <div className="pl-finished">
            <div className="relative">
              {state.finishedStep === focused.id && <Bloom key={state.completion} finish color={plan.ink}/>}
              <Mark stepId={focused.id} art={focused.art} />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => fill(focused)}>Desmarcar</Button>
            </div>
          </div>
        )}
        {!focused.art && (
          <Suspense fallback={null}>
            <LazyPainter plan={plan} step={focused} stamp={stamp} save={(art) => fill(focused, art)} />
          </Suspense>
        )}
        <div className="flex justify-center items-center gap-4 mt-2">
          {!focused.art && <Button onClick={() => fill(focused, quick(plan))}>Rellenar rápido</Button>}
          {steps.some((a) => a !== focused && !a.art) ? (
            <Button className={focused.art ? 'pl-primary' : ''} onClick={() => nextStep(focused)}>
              Siguiente paso
              <ArrowRight size={14} />
            </Button>
          ) : (
            focused.art && <Button onClick={() => zoom(undefined)}>Plan completo</Button>
          )}
        </div>
      </div>
    </motion.section>
  );
}
