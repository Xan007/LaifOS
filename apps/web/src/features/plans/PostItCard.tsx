import { Bloom, DrawCheck } from '../../components/ui/Completion';
import { canRestart, planLabel, planTiming } from './planDates';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AddLine } from './AddLine';
import { SegmentedControl, IconButton, Button, Chip } from '../../components/ui/Controls';
import { Substeps } from './Substeps';
import { beats, hover } from '../../lib/motion';
import { motion } from 'motion/react';
import { Paintbrush, ChevronDown, Pencil, Settings2, RotateCcw, Repeat2, Focus } from 'lucide-react';
import { quick, step, stage, type Plan, type Step } from './model';
import { Mark } from './Tools';
import { Editor } from './Editor';
import { usePaperLight } from './hooks/usePaperLight';
import { paper } from './paper';
import { type usePlans } from './hooks/usePlans';

export function PostItCard({ state }: { state: ReturnType<typeof usePlans> }) {
  const { events, light } = usePaperLight();
  const {
    large,
    resize,
    editing,
    edit,
    paint,
    ask,
    zoom,
    plan,
    steps,
    next,
    update,
    fill,
    style,
    draft,
    collapsed,
    setCollapsed,
    valid,
  } = state;
  const [adding, setAdding] = useState<string>();
  const [undoToast, setUndoToast] = useState<{ label: string; previous: Plan } | null>(null);

  useEffect(() => {
    if (!undoToast) return;
    const id = window.setTimeout(() => setUndoToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [undoToast]);

  const commitWithUndo = (nextPlan: Plan, label: string) => {
    const previous = plan;
    update(nextPlan);
    setUndoToast({ label, previous });
  };
  function row(t: Step) {
    const hasChildren = !!t.substeps?.length;
    const expanded = !collapsed[t.id];
    return (
      <motion.div layout="position" layoutDependency={large} key={t.id}>
        <div className="pl-row">
          <IconButton
            whileHover={hover.mark}
            className="pl-target relative"
            aria-pressed={!!t.art}
            aria-label={t.label}
            onClick={() => (plan.paintFirst ? paint(t) : fill(t, t.art ? undefined : quick(plan)))}
          >
            {state.finishedStep === t.id && <Bloom key={state.completion} finish color={plan.ink}/>}
            <Mark
              stepId={t.id}
              art={t.art}
              large={large}
              previewInk={plan.paintFirst || plan.stamp || plan.favorite ? undefined : plan.ink}
            />
          </IconButton>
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
            className="pl-child"
            aria-label={'Añadir sub-paso a ' + t.label}
            title="Añadir sub-paso"
            onClick={() => {
              setAdding(adding === t.id ? undefined : t.id);
              setCollapsed((prev) => ({ ...prev, [t.id]: false }));
            }}
          >
            + <span>Sub-paso</span>
          </IconButton>
          <IconButton
            className="pl-brush"
            title="Personalizar cuadrito"
            aria-label={'Pintar ' + t.label}
            onClick={() => paint(t)}
          >
            <Paintbrush size={16} />
          </IconButton>
        </div>
        {hasChildren && (
          <div id={'substeps-' + t.id} className="pl-subs" hidden={!expanded}>
            <Substeps {...{ t, plan, update }} />
          </div>
        )}
        {adding === t.id && (
          <div className="pl-subs">
            <AddLine
              label="Sub-paso"
              autoFocus
              onCancel={() => setAdding(undefined)}
              add={(label) =>
                commitWithUndo(
                  {
                    ...plan,
                    stages: plan.stages.map((s) => ({
                      ...s,
                      steps: s.steps.map((a) =>
                        a === t
                          ? { ...a, substeps: [...(a.substeps ?? []), { ...step(label), done: false }] }
                          : a,
                      ),
                    })),
                  },
                  'Sub-paso añadido',
                )
              }
            />
          </div>
        )}
      </motion.div>
    );
  }
  return (
    <div className="min-w-0">
      <header className="pl-actions mb-3 flex min-h-11 items-center justify-between gap-4 md:hidden">
        {editing ? (
          <Button onClick={() => edit(undefined)}>Cancelar</Button>
        ) : (
          <SegmentedControl aria-label="Tamaño de los cuadros" className="pl-switch">
            <Chip aria-pressed={!large} onClick={() => resize(false)}>
              Normal
            </Chip>
            <Chip aria-pressed={large} onClick={() => resize(true)}>
              Cuadros grandes
            </Chip>
          </SegmentedControl>
        )}
        <div className="flex items-center gap-2">
          <IconButton
            aria-label="Ajustes del post-it"
            title="Ajustes del post-it"
            onClick={() => style(true)}
          >
            <Settings2 size={16} />
            <span className="hidden sm:inline">Estilo</span>
          </IconButton>
          {editing ? (
            <Button
              className="pl-primary"
              disabled={!valid?.title}
              onClick={() => {
                if (valid) update(valid);
                edit(undefined);
              }}
            >
              Listo
            </Button>
          ) : (
            <Button onClick={() => edit(plan)}>
              <Pencil size={14} />
              Editar
            </Button>
          )}
        </div>
      </header>
      <motion.article
        key={draft.id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={'pl-paper pl-note ' + (large ? 'pl-large' : '')}
        style={paper(draft)}
        {...(!editing && events)}
      >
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
          <Editor plan={editing} set={edit} />
        ) : (
          <>
            <header className="flex items-center flex-wrap justify-between gap-2">
              <h1>{plan.title}</h1>
              {planTiming(plan) && (
                <div className="flex flex-wrap items-center gap-2">
                  <small>
                    {planTiming(plan)?.repeat && <Repeat2 size={13} />}
                    {planLabel(plan, state.today)}
                  </small>
                  {canRestart(plan, state.today) && steps.some((t) => t.art || t.substeps?.some((a) => a.done)) && (
                    <IconButton aria-label="Empezar otra vuelta" title="Empezar otra vuelta" onClick={() => ask(true)}>
                      <RotateCcw size={14} /> Otra vuelta
                    </IconButton>
                  )}
                </div>
              )}
            </header>
            {plan.stages.map((s) => (
              <section key={s.id}>
                {s.title && <h2>{s.title}</h2>}
                {s.steps.map(row)}
              </section>
            ))}
            <AddLine
              key={plan.id}
              add={(label) =>
                commitWithUndo(
                  {
                    ...plan,
                    stages: plan.stages.length
                      ? plan.stages.map((s, i) =>
                          i === plan.stages.length - 1 ? { ...s, steps: [...s.steps, step(label)] } : s,
                        )
                      : [stage('Pasos', label)],
                  },
                  'Paso añadido',
                )
              }
            />
            {next ? (
              <footer>
                <div className="min-w-0">
                  <small>Si no sabes por dónde empezar</small>
                  <p>{next.label}</p>
                </div>
                <Button whileHover={hover.action} onClick={() => zoom(next.id)}>
                  <Focus size={16} />
                  Enfocarme
                </Button>
              </footer>
            ) : (
              steps.length > 0 && (
                <footer role="status">
                  <span className="inline-flex items-center gap-2">
                    <DrawCheck size={18} animate={!!state.completion}/> Plan completo
                  </span>
                </footer>
              )
            )}
          </>
        )}
      </motion.article>
      {undoToast &&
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
    </div>
  );
}
