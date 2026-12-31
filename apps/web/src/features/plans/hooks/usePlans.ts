import {useContext} from 'react'
import {AgentRoute} from '../../chat/AgentRoute'
import { recordFill } from '../planDates';
import { useToday } from '../../schedule/useToday';
import { animate, useReducedMotion } from 'motion/react';
import { timing } from '../../../lib/motion';
import { useEffect, useRef, useState } from 'react';
import { type Plan, type Step, type Art, type PaintTarget, blank, clean } from '../model';
import { all } from '../paper';

export function usePlans(list: Plan[], save: (p: Plan) => void | Promise<boolean>) {
  const today = useToday();
  const [loose, show] = useState(false);
  const [empty] = useState(blank);
  const [active, select] = useState(list[0]?.id);
  const [large, resize] = useState(false);
  const [editing, edit] = useState<Plan>();
  const [painting, paint] = useState<PaintTarget>();
  const [confirm, ask] = useState(false);
  const [focus, zoom] = useState<string>();
  const [pending, setPending] = useState<Record<string, Plan>>({});
  const stored = list.find((p) => p.id === active) ?? list[0] ?? empty;
  const plan = pending[stored.id] ?? stored;
 const {route,current}=useContext(AgentRoute)
useEffect(()=>{show(route.view==='pendientes');if(route.planId)select(route.planId);zoom(route.stepId)},[route])
 useEffect(()=>{current.planId=plan.id;current.stepId=focus;return ()=>{delete current.planId;delete current.stepId}},[current,plan.id,focus])
  const steps = all(plan);
  const next = steps.find((t) => !t.art);
  const focused = steps.find((t) => t.id === focus);
  const [revision, setRevision] = useState(0);
  function update(p: Plan) {
    if (p.keepsake?.finished && (!all(p).length || all(p).some(step=>!step.art))) {
      p = {...p, keepsake:{...p.keepsake, finished:undefined, pinned:false}};
    }
    setRevision(value => value + 1);
    const saved = save(p);
    select(p.id);
    // Keep rapid strokes and consecutive lines in sync while the vault serializes writes.
    if (saved) {
      setPending(current => ({ ...current, [p.id]: p }));
      const settle = () => setPending(current => {
        if (current[p.id] !== p) return current;
        const next = { ...current };
        delete next[p.id];
        return next;
      });
      void saved.then(settle, settle);
    }
    return saved;
  }
  const reduced = useReducedMotion();
  const sequence = useRef(0);
  const [completion, setCompletion] = useState<{ key: number; planId: string; stepId: string }>();
  const showCompletion = !loose && !editing && !reduced && completion?.planId === plan.id && !next;
  useEffect(() => {
    if (completion && !showCompletion) setCompletion(undefined);
  }, [completion, showCompletion]);

  function fill(t: PaintTarget, art?: Art, source?: DOMRect) {
    const isSubstep = Boolean(t.parentStepId);
    const key = ++sequence.current;
    const last = !isSubstep && !reduced && art && !t.art && steps.every(step => step.id === t.id || step.art);
    if (!isSubstep && !art) setCompletion(undefined);
    if (source?.width && art && !reduced) {
      const box = document.getElementById('plan-mark-' + t.id);
      const target = box?.getBoundingClientRect();
      if (box && target?.width) {
        const x = source.x + source.width / 2 - target.x - target.width / 2;
        const y = source.y + source.height / 2 - target.y - target.height / 2;
        // Keep both transform lists identical. Interpolating scale to 'none' can resolve to zero.
        animate(
          box,
          {
            transform: [
              `translate(${x}px, ${y}px) scale(${source.width / target.width})`,
              'translate(0px, 0px) scale(1)',
            ],
          },
          { ...timing.reveal, delay: timing.quick.duration },
        );
      }
    }
    const nextPlan: Plan = isSubstep
      ? {
          ...plan,
          stages: plan.stages.map((s) => ({
            ...s,
            steps: s.steps.map((a) =>
              a.id === t.parentStepId
                ? {
                    ...a,
                    substeps: a.substeps?.map((sub) =>
                      sub.id === t.id ? { ...sub, art, done: Boolean(art) } : sub,
                    ),
                  }
                : a,
            ),
          })),
        }
      : recordFill(plan, {
          ...plan,
          stages: plan.stages.map((s) => ({
            ...s,
            steps: s.steps.map((a) => (a.id === t.id ? { ...a, art } : a)),
          })),
        }, today);
    const result = update(nextPlan);
    paint(undefined);
    // Vault writes are asynchronous. Wait for the same successful edit before celebrating.
    if (last) void Promise.resolve(result).then(saved => {
      if (saved !== false && sequence.current === key) {
        setCompletion({ key, planId: plan.id, stepId: t.id });
      }
    });
  }

  const [settings, style] = useState(false);
  const draft = editing ?? plan;
  function stamp(url: string) {
    update({ ...plan, stamp: url, favorite: undefined });
  }
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  function nextStep(t: Step) {
    const i = steps.indexOf(t);
    zoom([...steps.slice(i + 1), ...steps.slice(0, i)].find((a) => !a.art)?.id);
  }
  const index = focused ? steps.indexOf(focused) : 0;
  const valid = editing && clean(editing);
  return {
    today,
    finishedStep: showCompletion ? completion.stepId : undefined,
    completion: showCompletion ? completion.key : undefined,
    clearCompletion: (key: number) =>
      setCompletion((current) => (current?.key === key ? undefined : current)),
    loose,
    show,
    list,
    select,
    large,
    resize,
    editing,
    edit,
    painting,
    paint,
    confirm,
    ask,
    zoom,
    plan,
    steps,
    next,
    focused,
    update,
    revision,
    fill,
    settings,
    style,
    draft,
    stamp,
    collapsed,
    setCollapsed,
    nextStep,
    index,
    valid,
  };
}
