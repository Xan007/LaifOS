import type { Vault } from '../compras/types';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { NavigationHistoryProvider, useBackHandler } from '../../lib/navigation-history';
import { createPortal } from 'react-dom';
import { defaults, beats } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { SwipeableSubTabs } from '../../components/ui/SwipeableSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { ensureHandwritingFont } from '../../styles/fonts';
import { blank, reset, type Plan } from './model';
import { Settings } from './Settings';
import { paper } from './paper';
import './plans.css';
import { usePlans } from './hooks/usePlans';
import { Pending } from './Pending';
import type { Tasks } from './types';
import { usePending } from './hooks/usePending';
import { FocusModeView } from './FocusModeView';
import { PlansHeader, type PlansTabId } from './PlansHeader';
import { PlansMobileList } from './PlansMobileList';
import { PostItCard } from './PostItCard';
import { usePlansDesktopHeader } from './usePlansDesktopHeader';

const LazyShopping = lazy(() => import('../compras/Shopping').then((m) => ({ default: m.Shopping })));
const LazyPainter = lazy(() => import('./Painter').then((m) => ({ default: m.Painter })));

export function PlansView({
  vault,
  list: plans,
  save,
  remove,
  tasks,
  subView,
  onSubViewChange,
  selectedPlanId,
  onSelectPlan,
  createRequestKey = 0,
}: {
  vault?: Vault;
  list: Plan[];
  save: (plan: Plan) => void | Promise<boolean>;
  remove: (id: string) => void;
  tasks: Tasks;
  subView?: PlansTabId;
  onSubViewChange?: (next: PlansTabId) => void;
  selectedPlanId?: string;
  onSelectPlan?: (id: string) => void;
  createRequestKey?: number;
}) {
  const { isDesktop } = useWorkspaceShell();
  useEffect(() => { ensureHandwritingFont(); }, []);
  const [shopping, shop] = useState(subView === 'shopping');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  useBackHandler(!onSubViewChange && shopping, () => shop(false), 'plans-shopping');
  const state = usePlans(plans, save);
  const [creating, create] = useState<Plan>();
  const {
    loose, show: rawShow, list, select: rawSelect, large, resize, editing, edit,
    painting, paint, confirm, ask, plan, focused, zoom, update, fill, settings, style,
    draft, stamp, completion, clearCompletion, valid,
  } = state;

  const select = (id: string) => {
    rawSelect(id);
    onSelectPlan?.(id);
  };

  useEffect(() => {
    if (selectedPlanId && selectedPlanId !== plan.id) rawSelect(selectedPlanId);
  }, [plan.id, rawSelect, selectedPlanId]);

  const lastCreateKey = useRef(createRequestKey);
  useEffect(() => {
    if (createRequestKey > lastCreateKey.current) {
      lastCreateKey.current = createRequestKey;
      create(blank());
    }
  }, [createRequestKey]);

  useEffect(() => {
    if (!subView) return;
    shop(subView === 'shopping');
    rawShow(subView === 'pending');
  }, [subView, rawShow]);

  const activeTab: PlansTabId = shopping ? 'shopping' : loose ? 'pending' : 'plans';
  const selectTab = (next: PlansTabId) => {
    shop(next === 'shopping');
    if (next !== 'shopping') rawShow(next === 'pending');
    onSubViewChange?.(next);
  };

  useBackHandler(!onSubViewChange && loose, () => rawShow(false), 'plans-pending');
  useBackHandler(Boolean(focused), () => zoom(undefined), 'plans-focus');
  useBackHandler(!isDesktop && activeTab === 'plans' && mobileDetailOpen && list.length > 0, () => setMobileDetailOpen(false), 'plans-mobile-detail');

  const pending = usePending(tasks, save, (id) => {
    select(id);
    selectTab('plans');
    setMobileDetailOpen(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  usePlansDesktopHeader({
    focused: Boolean(focused), activeTab, list, plan, large, resize, editing, edit, valid, update, style,
    onSelectPlan: select, onSelectTab: selectTab, onNewPlan: () => create(blank()),
    canCleanDone: pending.view === 'done' && pending.visible.length > 0,
    onCleanDone: () => pending.ask(true),
  });

  const showMobileDetail = list.length === 0 || mobileDetailOpen;

  return (
    <MotionConfig reducedMotion="user">
      <div className="pl w-full">
        {completion &&
          createPortal(
            <motion.div
              key={completion} aria-hidden className="pl-ambient-wave" style={paper(plan)}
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
          <motion.div transition={defaults} initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="workspace-page">
            <PlansHeader
              activeTab={activeTab} onTabChange={selectTab} editing={!!editing}
              onNewPlan={() => create(blank())}
              canCleanDone={pending.view === 'done' && pending.visible.length > 0}
              onCleanDone={() => pending.ask(true)}
            />
            <SwipeableSubTabs
              tabs={['plans', 'pending', 'shopping'] as const}
              active={activeTab}
              onChange={selectTab}
              disabled={Boolean(focused || editing || creating || settings || painting || confirm)}
            >
              {activeTab === 'shopping' ? (
                <LoadSurface kind="shopping">
                  {vault ? (
                    <LazyShopping vault={vault} />
                  ) : (
                    <NavigationHistoryProvider labLayers><LazyShopping /></NavigationHistoryProvider>
                  )}
                </LoadSurface>
              ) : activeTab === 'pending' ? (
                <div className="pl-desk"><Pending state={pending} /></div>
              ) : isDesktop ? (
                <div className="pl-desk mx-auto w-full max-w-2xl">
                  {list.length ? <PostItCard state={state} /> : <p className="py-6 text-sm text-[var(--ink-soft)]">Crea un plan con un nombre. Los pasos pueden esperar.</p>}
                </div>
              ) : showMobileDetail ? (
                <div className="pl-desk">
                  {list.length > 0 && (
                    <div className="mb-3 flex min-h-10 items-center">
                      <button type="button" onClick={() => setMobileDetailOpen(false)} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-2 text-sm font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
                        <ArrowLeft size={16} /><span>Planes</span>
                      </button>
                    </div>
                  )}
                  {list.length ? <PostItCard state={state} /> : <p className="py-3 text-sm text-[var(--ink-soft)]">Crea un plan con un nombre. Los pasos pueden esperar.</p>}
                </div>
              ) : (
                <PlansMobileList list={list} draftId={draft.id} editing={!!editing} today={state.today} onSelect={(id) => { select(id); setMobileDetailOpen(true); }} />
              )}
            </SwipeableSubTabs>
          </motion.div>
        )}
        <AnimatePresence>
          {creating && (
            <Settings key="create" creating initial={creating} close={() => create(undefined)} save={(p) => { update(p); onSelectPlan?.(p.id); create(undefined); }} />
          )}
          {settings && (
            <Settings key="settings" initial={draft} remove={editing ? undefined : () => { remove(plan.id); style(false); }} close={() => style(false)} save={(p) => { if (editing) edit(p); else update(p); style(false); }} />
          )}
          {painting && (
            <BottomSheet key="painting" title={painting.label} close={() => paint(undefined)}>
              <Suspense fallback={null}>
                <LazyPainter plan={plan} step={painting} stamp={stamp} save={(art, source) => fill(painting, art, source)} />
              </Suspense>
            </BottomSheet>
          )}
          {confirm && (
            <BottomSheet key="confirm" title="¿Empezar otra vuelta?" close={() => ask(false)}>
              <p className="py-3 text-sm">Se limpiarán los cuadritos y los subpasos. Se conservan los pasos y el historial de vueltas.</p>
              <div className="flex justify-end gap-3">
                <Button onClick={() => ask(false)}>Cancelar</Button>
                <Button className="pl-primary" onClick={() => { update(reset(plan)); ask(false); }}>Empezar otra vuelta</Button>
              </div>
            </BottomSheet>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
