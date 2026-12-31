import { BackPage, BackPageLink } from '../album/BackPage';
import { AlbumLink } from '../album/Album';
import { DrawCheck } from '../../components/ui/Completion';
import { canRestart, isNewCycleReady, planLabel, planTiming } from './planDates';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AddLine } from './AddLine';
import { IconButton, Button } from '../../components/ui/Controls';
import { Substeps } from './Substeps';
import { beats, hover } from '../../lib/motion';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Paintbrush, ChevronDown, Pencil, Settings2, RotateCcw, Repeat2, Focus } from 'lucide-react';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { PlanScheduleSheet } from './PlanScheduleSheet';
import { PlanCompleteBurst } from './PlanCompleteBurst';
import { appendSteps, reset, type Plan, type Step } from './model';
import { StepSquare } from './StepSquare';
import { Editor } from './Editor';
import { usePaperLight } from './hooks/usePaperLight';
import { paper } from './paper';
import { type usePlans } from './hooks/usePlans';

export function PostItCard({ state }: { state: ReturnType<typeof usePlans> }) {
  const {
    large,
    editing,
    edit,
    paint,
    ask,
    zoom,
    plan,
    steps,
    next,
    update,
    style,
    draft,
    collapsed,
    setCollapsed,
    valid,
  } = state;
  const finish = draft.finish ?? 'matte';
  const hasFoil = finish !== 'matte';
  const { surfaceRef, events, light } = usePaperLight(!editing);
  const reduced = useReducedMotion();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [undoToast, setUndoToast] = useState<{ label: string; previous: Plan; revision: number } | null>(null);
  const activeTiming = planTiming(plan);
  const readyForNewCycle = isNewCycleReady(plan, state.today);
  const isCompleted = !next && steps.length > 0 && !readyForNewCycle;
  const showBack = flipped && !editing;

  useEffect(() => {
    if (!state.completion) return;
    playCheckSoft();
    triggerHaptic('medium');
  }, [state.completion]);

  useEffect(() => {
    setFlipped(false);
  }, [plan.id]);

  useEffect(() => {
    if (editing) setFlipped(false);
  }, [editing]);

  useEffect(() => {
    if (!undoToast) return;
    const id = window.setTimeout(() => setUndoToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [undoToast]);

  const commitWithUndo = (nextPlan: Plan, label: string) => {
    const previous = plan;
    const revision = state.revision + 1;
    const result = update(nextPlan);
    setUndoToast({ label, previous, revision });
    if (result) void result.then(ok => {
      if (!ok) setUndoToast(current => current?.revision === revision ? null : current);
    });
  };
  function row(t: Step) {
    const hasChildren = !!t.substeps?.length;
    const expanded = !collapsed[t.id];
    return (
      <motion.div layout="position" layoutDependency={large} key={t.id}>
        <div className="pl-row" data-filled={!!t.art}>
          <StepSquare step={t} state={state} />
          {hasChildren ? (
            <IconButton
              className="pl-disclosure"
              aria-expanded={expanded}
              aria-controls={'substeps-' + t.id}
              aria-label={(expanded ? 'Ocultar' : 'Mostrar') + ' subpasos de ' + t.label}
              onClick={() => setCollapsed((prev) => ({ ...prev, [t.id]: !prev[t.id] }))}
            >
              {t.label}
              <ChevronDown size={16} />
            </IconButton>
          ) : (
            <motion.span layout="position" layoutId={`plan-label-${t.id}`} layoutDependency={large}>
              {t.label}
            </motion.span>
          )}
          <IconButton
            className="pl-brush"
            title="Pintar o poner un GIF"
            aria-label={'Pintar o poner un GIF en ' + t.label}
            onClick={() => paint(t)}
          >
            <Paintbrush size={16} />
          </IconButton>
        </div>
        {hasChildren && (
          <div id={'substeps-' + t.id} className="pl-subs" hidden={!expanded}>
            <Substeps t={t} state={state} />
          </div>
        )}
      </motion.div>
    );
  }
  return (
    <motion.div
      key={draft.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-w-0 pl-flip-scene"
    >
      <div
        ref={surfaceRef}
        className="pl-tilt-wrap"
        {...(!editing && events)}
      >
      <div className={'pl-flip-card' + (showBack ? ' is-flipped' : '')}>
        <article
          data-finish={finish}
          data-completed={isCompleted ? 'true' : undefined}
          className={'pl-face pl-face-front pl-paper pl-note ' + (large ? 'pl-large' : '')}
          style={paper(draft)}
          aria-hidden={showBack}
          inert={showBack || undefined}
        >
        {!editing && hasFoil && (
          <div aria-hidden className="pl-foil-layer">
            <span className="pl-foil" />
            <span className="pl-glare" />
          </div>
        )}
        {state.completion && !reduced && (
          <div key={`sweep-${state.completion}`} aria-hidden className="pl-complete-sweep" />
        )}
        {state.completion && <PlanCompleteBurst triggerKey={state.completion} />}
        {!editing && (
          <div aria-hidden className="pl-light-mask">
            <motion.span className="pl-cursor-light" style={light} />
          </div>
        )}
        {state.completion && (
          <motion.span
            aria-hidden
            key={state.completion}
            className="pl-paper-light"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={beats.completion}
          />
        )}
        {editing ? (
          <>
            <header className="flex items-center justify-between gap-2">
              <Button onClick={() => edit(undefined)}>Cancelar</Button>
              <Button className="pl-primary" disabled={!valid?.title} onClick={() => {
                if (valid) update(valid);
                edit(undefined);
              }}>Listo</Button>
            </header>
            <Editor plan={editing} set={edit} />
          </>
        ) : (
          <>
            <header className="pl-note-head">
              <h1>{plan.title}</h1>
              <IconButton aria-label="Editar pasos" title="Editar pasos y subpasos" onClick={() => edit(plan)}>
                <Pencil size={16} />
              </IconButton>
              <IconButton aria-label="Papel y tinta" title="Papel y tinta" onClick={() => style(true)}>
                <Settings2 size={17} />
              </IconButton>
            </header>
            <div className="pl-meta">
              {steps.length > 0 && <small aria-live="polite">{steps.filter(t => t.art).length} de {steps.length}</small>}
              <Button aria-label={activeTiming ? 'Editar fechas y repetición' : 'Programar o repetir plan'}
                onClick={() => setScheduleOpen(true)}>
                {activeTiming?.repeat ? <Repeat2 size={14} /> : <CalendarDays size={14} />}
                {activeTiming ? planLabel(plan, state.today) : 'Fecha'}
              </Button>
              {canRestart(plan, state.today) && !readyForNewCycle && steps.some(t => t.art || t.substeps?.some(a => a.done)) && (
                <IconButton aria-label="Empezar otra vuelta" title="Empezar otra vuelta" onClick={() => ask(true)}>
                  <RotateCcw size={15} />
                </IconButton>
              )}
              {next && <Button className="ml-auto" whileHover={hover.action} onClick={() => zoom(next.id)}>
                <Focus size={15} /> Enfocarme
              </Button>}
            </div>
            <BackPageLink plan={plan} onFlip={() => setFlipped(true)} />
            {plan.stages.map((s) => (
              <section key={s.id}>
                {s.title && (s.title !== 'Pasos' || plan.stages.length > 1) && <h2>{s.title}</h2>}
                {s.steps.map(row)}
              </section>
            ))}
            <AddLine add={labels => commitWithUndo(appendSteps(plan, labels),
              labels.length === 1 ? 'Paso añadido' : 'Pasos añadidos')} />
            {steps.length > 0 && !steps.some(t => t.art) && (
              <small className="mt-2">Toca o raya un cuadrito para llenarlo.</small>
            )}
            {!next && steps.length > 0 && (
                readyForNewCycle ? (
                  <footer role="status">
                    <div className="min-w-0">
                      <small>Nueva vuelta disponible</small>
                      <p>Listo para empezar otra vez</p>
                    </div>
                    <Button
                      whileHover={hover.action}
                      onClick={() => commitWithUndo(reset(plan), 'Nueva vuelta lista')}
                    >
                      <RotateCcw size={15} />
                      Empezar vuelta
                    </Button>
                  </footer>
                ) : (
                  <footer role="status">
                    <span className="inline-flex items-center gap-2.5 font-medium">
                      <motion.span
                        key={state.completion ?? 'seal'}
                        className="pl-complete-seal"
                        initial={state.completion && !reduced ? { scale: 1.4, rotate: -16, opacity: 0 } : false}
                        animate={{ scale: 1, rotate: -5, opacity: 1 }}
                        transition={{ type: 'spring', duration: 0.45, bounce: 0.25 }}
                      >
                        <DrawCheck size={15} animate={!!state.completion} />
                      </motion.span>
                      Plan completo
                    </span>
                    <AlbumLink page="stack" planId={plan.id}>Ver la pila</AlbumLink>
                  </footer>
                )
            )}
            {!editing && (
              <button
                type="button"
                className="pl-corner-flip"
                aria-label="Voltear al reverso"
                title="Voltear al reverso"
                onClick={() => setFlipped(true)}
              />
            )}
          </>
        )}
        </article>
        {!editing && (
          <article
            data-finish={finish}
            className={'pl-face pl-face-back pl-paper pl-note ' + (large ? 'pl-large' : '')}
            style={paper(draft)}
            aria-hidden={!showBack}
            inert={!showBack || undefined}
          >
            {hasFoil && (
              <div aria-hidden className="pl-foil-layer">
                <span className="pl-foil" />
                <span className="pl-glare" />
              </div>
            )}
            <BackPage
              plan={plan}
              open={showBack}
              onClose={() => setFlipped(false)}
              save={update}
            />
          </article>
        )}
      </div>
      </div>
      {scheduleOpen && (
        <PlanScheduleSheet
          value={activeTiming}
          history={plan.completions}
          onClose={() => setScheduleOpen(false)}
          onSave={(timing) => update({ ...plan, timing, daily: false })}
        />
      )}
      {undoToast && !editing && state.revision === undoToast.revision &&
        typeof document !== 'undefined' &&
        createPortal(
          <motion.div
            role="status"
            className="todo-notice"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <span>{undoToast.label}</span>
            <Button
              onClick={() => {
                update(undoToast.previous);
                setUndoToast(null);
              }}
            >
              Deshacer
            </Button>
          </motion.div>,
          document.body,
        )}
    </motion.div>
  );
}
