import { Shopping } from '../compras/Shopping';
import type { Vault } from '../compras/types';
import { planLabel, planTiming } from './planDates';
import { useEffect, useState } from 'react';
import { NavigationHistoryProvider, useBackHandler } from '../../lib/navigation-history';
import { createPortal } from 'react-dom';
import { springs, defaults, beats, hover } from '../../lib/motion';
import { Chip, IconButton, Button } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { FocusWorkspaceLayout } from '../../components/layout/FocusWorkspaceLayout';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Plus, Repeat2 } from 'lucide-react';
import { blank, reset, type Plan } from './model';
import { Mark } from './Tools';
import { Painter } from './Painter';
import { Settings } from './Settings';
import { all, paper } from './paper';
import './plans.css';
import { usePlans } from './hooks/usePlans';
import { Pending } from './Pending';
import type { Tasks } from './types';
import { usePending } from './hooks/usePending';
import { FocusModeView } from './FocusModeView';
import { PostItCard } from './PostItCard';

export function PlansView({
  vault,
  list: plans,
  save,
  remove,
  tasks,
  subView,
  onSubViewChange,
}: {
  vault?: Vault;
  list: Plan[];
  save: (plan: Plan) => void | Promise<boolean>;
  remove: (id: string) => void;
  tasks: Tasks;
  subView?: 'plans' | 'pending';
  onSubViewChange?: (next: 'plans' | 'pending') => void;
}) {
  const [shopping, shop] = useState(false);
  useBackHandler(shopping, () => shop(false), 'plans-shopping');
  const state = usePlans(plans, save);
  const [creating, create] = useState<Plan>();
  const {
    loose,
    show: rawShow,
    list,
    select,
    editing,
    edit,
    painting,
    paint,
    confirm,
    ask,
    plan,
    focused,
    zoom,
    update,
    fill,
    settings,
    style,
    draft,
    stamp,
    completion,
    clearCompletion,
  } = state;
  useEffect(() => {
    if (!subView) return;
    rawShow(subView === 'pending');
  }, [subView, rawShow]);
  const show = (nextLoose: boolean) => {
    rawShow(nextLoose);
    onSubViewChange?.(nextLoose ? 'pending' : 'plans');
  };
  useBackHandler(!onSubViewChange && loose, () => rawShow(false), 'plans-pending');
  useBackHandler(Boolean(focused), () => zoom(undefined), 'plans-focus');
  const pending = usePending(tasks, save, (id) => {
    select(id);
    show(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  return (
    <MotionConfig reducedMotion="user">
      <div className="pl w-full">
        {completion &&
          createPortal(
            <motion.div
              key={completion}
              aria-hidden
              className="pl-ambient-wave"
              style={paper(plan)}
              initial={{ scale: 0.32, opacity: 0 }}
              animate={{ scale: 1.45, opacity: [0, 0.45, 0] }}
              transition={beats.completion}
              onAnimationComplete={() => clearCompletion(completion)}
            />,
            document.body,
          )}
        {focused ? (
          <FocusModeView {...{ state, focused }} />
        ) : (
          <>
            <motion.div
              transition={defaults}
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="workspace-page"
            >
              <header className="workspace-header">
                <div className="workspace-tabs">
                  {['Planes', 'Pendientes', 'Compras'].map((name, i) => (
                    <Chip
                      key={name}
                      whileHover={{ opacity: 1 }}
                      disabled={!!editing}
                      aria-pressed={(shopping ? 2 : Number(loose)) === i}
                      onClick={() => {
                        shop(i === 2);
                        if (i !== 2) show(!!i);
                      }}
                    >
                      {name}
                      {(shopping ? 2 : Number(loose)) === i && (
                        <motion.span
                          className="workspace-underline"
                          layoutId="pl-underline"
                          transition={springs.snappy}
                        />
                      )}
                    </Chip>
                  ))}
                </div>
                {shopping ? null : !loose ? (
                  <IconButton
                    whileHover={hover.action}
                    className="pl-new workspace-action"
                    disabled={!!editing}
                    aria-label="Nuevo plan"
                    onClick={() => create(blank())}
                  >
                    <Plus size={15} /> <span className="new-plan-label">Nuevo plan</span>
                  </IconButton>
                ) : (
                  pending.view === 'done' &&
                  pending.visible.length > 0 && (
                    <Button className="text-[var(--ink-soft)]" onClick={() => pending.ask(true)}>
                      Limpiar hechos
                    </Button>
                  )
                )}
              </header>
              {shopping ? (
                <motion.div
                  key="tab-shopping"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={defaults}
                >
                  {vault ? (
                    <Shopping vault={vault} />
                  ) : (
                    <NavigationHistoryProvider labLayers>
                      <Shopping />
                    </NavigationHistoryProvider>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={loose ? 'tab-pending' : 'tab-plans'}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={defaults}
                  className="pl-desk"
                >
                  {loose ? (
                    <Pending state={pending} />
                  ) : (
                    <FocusWorkspaceLayout
                      storageKey="plans"
                      panelLabel="Mis planes"
                      mobilePattern="stack"
                      mobileBackLabel="Planes"
                      mobileShowDetail={list.length === 0 ? true : undefined}
                      panel={({ closeMobile }) => (
                        <nav aria-label="Mis planes" className="flex flex-col gap-2.5 p-0.5">
                          {list.map((p) => (
                            <Chip
                              disabled={!!editing}
                              key={p.id}
                              whileHover={hover.paper}
                              className="pl-paper pl-mini"
                              style={paper(p)}
                              aria-pressed={draft.id === p.id}
                              onClick={() => {
                                select(p.id);
                                closeMobile();
                              }}
                            >
                              <strong className="w-full truncate">{p.title}</strong>
                              {planTiming(p) && (
                                <small>
                                  {planTiming(p)?.repeat && <Repeat2 size={12} />}
                                  <span>{planLabel(p, state.today)}</span>
                                </small>
                              )}
                              <span className="mt-0.5 flex flex-wrap gap-1.5">
                                {all(p).map((t) => (
                                  <Mark key={t.id} art={t.art} />
                                ))}
                              </span>
                            </Chip>
                          ))}
                        </nav>
                      )}
                    >
                      {list.length ? (
                        <PostItCard state={state} />
                      ) : (
                        <p className="py-3 text-sm text-[var(--ink-soft)]">
                          Crea un plan con un nombre. Los pasos pueden esperar.
                        </p>
                      )}
                    </FocusWorkspaceLayout>
                  )}
                </motion.div>
              )}
            </motion.div>
          </>
        )}
        <AnimatePresence>
          {creating && (
            <Settings
              key="create"
              creating
              initial={creating}
              close={() => create(undefined)}
              save={(p) => {
                update(p);
                create(undefined);
              }}
            />
          )}
          {settings && (
            <Settings
              key="settings"
              initial={draft}
              remove={
                editing
                  ? undefined
                  : () => {
                      remove(plan.id);
                      style(false);
                    }
              }
              close={() => style(false)}
              save={(p) => {
                if (editing) edit(p);
                else update(p);
                style(false);
              }}
            />
          )}
          {painting && (
            <BottomSheet key="painting" title={painting.label} close={() => paint(undefined)}>
              <Painter
                plan={plan}
                step={painting}
                stamp={stamp}
                save={(art, source) => fill(painting, art, source)}
              />
            </BottomSheet>
          )}
          {confirm && (
            <BottomSheet key="confirm" title="¿Empezar otra vuelta?" close={() => ask(false)}>
              <p className="text-sm py-3">
                Se limpiarán los cuadritos y los subpasos. Se conservan los pasos y el historial de vueltas.
              </p>
              <div className="flex justify-end gap-3">
                <Button onClick={() => ask(false)}>Cancelar</Button>
                <Button
                  className="pl-primary"
                  onClick={() => {
                    update(reset(plan));
                    ask(false);
                  }}
                >
                  Empezar otra vuelta
                </Button>
              </div>
            </BottomSheet>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
