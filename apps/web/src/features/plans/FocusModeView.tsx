import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Paintbrush } from 'lucide-react';
import { Bloom } from '../../components/ui/Completion';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { quick, type Step } from './model';
import type { usePlans } from './hooks/usePlans';
import { Substeps } from './Substeps';
import { Mark } from './Tools';
import { Clock } from './Clock';

export function FocusModeView({ state, focused }: { state: ReturnType<typeof usePlans>; focused: Step }) {
  useImmersiveMode(true, 'plans-focus-mode');
  const { zoom, plan, steps, update, fill, nextStep, index, paint } = state;
  const reduced = useReducedMotion();
  const title = useRef<HTMLHeadingElement>(null);
  const hasNext = steps.some(step => step.id !== focused.id && !step.art);
  const completed = steps.filter(step => step.art).length;

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView?.({ block: 'nearest' });
  }, [focused.id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      event.preventDefault();
      zoom(undefined);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [zoom]);

  return (
    <section className="pl-focus mx-auto w-full max-w-lg">
      <header className="flex items-center justify-between gap-4">
        <Button className="min-w-0" onClick={() => zoom(undefined)} aria-label="Volver al plan">
          <ArrowLeft size={16} className="shrink-0" />
          <span className="truncate">{plan.title}</span>
        </Button>
        <span className="shrink-0 text-xs tabular-nums text-[var(--ink-soft)]">Paso {index + 1} de {steps.length}</span>
      </header>
      <div role="progressbar" aria-label="Pasos completos" aria-valuenow={completed} aria-valuemax={steps.length}
        className="h-0.5 overflow-hidden rounded-full bg-[var(--line)]">
        <motion.div className="h-full origin-left bg-[var(--accent)]" initial={false}
          animate={{ scaleX: completed / steps.length }} transition={reduced ? { duration: 0 } : timing.quick} />
      </div>
      <motion.div key={focused.id} className="pl-task"
        initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={timing.reveal}>
        <h1 ref={title} tabIndex={-1} className="text-balance text-center font-semibold tracking-tight">
          {focused.label}
        </h1>
        {focused.art ? (
          <div className="pl-finished">
            <div className="relative">
              {state.finishedStep === focused.id && <Bloom key={state.completion} finish color={plan.ink} />}
              <Mark stepId={focused.id} art={focused.art} />
            </div>
            <Button onClick={() => fill(focused)}>Desmarcar</Button>
          </div>
        ) : (
          <>
            {Boolean(focused.substeps?.length) && (
              <div className="pl-subs"><Substeps t={focused} {...{ plan, update }} /></div>
            )}
            <Clock />
          </>
        )}
        <div className="pl-focus-actions">
          {focused.art ? (
            <Button className="pl-primary" onClick={() => hasNext ? nextStep(focused) : zoom(undefined)}>
              {hasNext ? 'Siguiente paso' : 'Plan completo'} <ArrowRight size={16} />
            </Button>
          ) : (
            <>
              <Button className="pl-primary" onClick={() => fill(focused, quick(plan))}>
                <Check size={16} /> Completar
              </Button>
              <Button onClick={() => paint(focused)}><Paintbrush size={15} /> Pintar</Button>
              {hasNext && <Button onClick={() => nextStep(focused)}>Saltar <ArrowRight size={15} /></Button>}
            </>
          )}
        </div>
      </motion.div>
    </section>
  );
}
