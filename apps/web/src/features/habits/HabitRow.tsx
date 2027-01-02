import { QuickLeafNote } from './QuickLeafNote';
import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { canSowNextGeneration, describeTrainingLinkEs, type WorkoutTemplate } from '@laifos/core';
import { ArrowUpRight, CalendarDays, ChevronDown, Dumbbell, Pencil, Pin } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { playLeafPlant, triggerHaptic } from '../../lib/sound-haptics';
import { civil } from '../schedule/calendar';
import { Canopy } from './Canopy';
import { dayKey, type Habit, type RecordAction } from './habits';
import { HabitHistoryPanel } from './HabitHistoryPanel';
import { buildNextGenerationPatch } from './habitStoreHelpers';
import { LeafActions } from './LeafActions';
import { LeafEditPopover, type LeafTarget } from './LeafEditPopover';
import { color, currentGenerationLeaves, growthFor, lastCompletedDate, leafFor, leaves, weeklyQuotaFor } from './leaves';
import { RebirthSheet, type RebirthChoice } from './RebirthSheet';
import { createRoot } from './rootHelpers';
import type { HabitRootAiContext } from './rootIdeas';
import { Roots } from './Roots';
import { leafHues, speciesFor } from './species';
import { usePendingBurn } from './usePendingBurn';
import { WeeklyQuotaStrip } from './WeeklyQuotaStrip';

const StartBridgeSheet = lazy(() =>
  import('./StartBridgeSheet').then((m) => ({ default: m.StartBridgeSheet })),
);

export interface HabitRowProps {
  habit: Habit;
  ai?: HabitRootAiContext;
  onEdit: () => void;
  onPin: () => void;
  trainingLink?: { linked: boolean; previous?: string; toggle: () => void };
  onOpenMobileList?: () => void;
  onGoToTraining?: () => void;
  trainingTemplates?: readonly WorkoutTemplate[];
  record: (date: string, action: RecordAction) => void;
  update: (patch: Partial<Habit>) => void;
}

const iconBtn = 'grid size-11 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]';

export function HabitRow({
  habit, ai, onEdit, onPin, onOpenMobileList, onGoToTraining, trainingTemplates = [], record, update,
}: HabitRowProps) {
  const { isDesktop } = useWorkspaceShell();
  const [target, setTarget] = useState<LeafTarget>();
  const [selectedRootId, setSelectedRootId] = useState<string>();
  const [sectionTab, setSectionTab] = useState<'roots' | 'history'>('roots');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [rebirthOpen, setRebirthOpen] = useState(false);
  const [plantingRequest, setPlantingRequest] = useState<{ date: string; kind: 'full' | 'minimal'; token: number } | null>(null);
  const [rootPulseKey, setRootPulseKey] = useState(0);

  const today = dayKey();
  const todayLeaf = leafFor(habit.log[today]);
  const success = habit.successDefinition || habit.positiveLabel;
  const currentLeaves = currentGenerationLeaves(habit);
  const growth = useMemo(() => growthFor(habit), [habit]);
  const quota = useMemo(() => weeklyQuotaFor(habit), [habit]);
  const totalLeaves = leaves(habit).length;
  const sownToday = Boolean(lastCompletedDate(habit) && lastCompletedDate(habit)! >= civil());
  const trainingLinkLabel = describeTrainingLinkEs(habit.linkedTraining, trainingTemplates);
  const { burningLeafDate, recentBurn, dismissBurn } = usePendingBurn(habit, update);

  const handleSowNextGeneration = (choice: RebirthChoice) => {
    if (!canSowNextGeneration(growth.structuralTotal) || !currentLeaves.length) return;
    const currentSpecies = speciesFor(habit);
    const lastLeafCivil = civil(new Date(currentLeaves[currentLeaves.length - 1].date));
    update(buildNextGenerationPatch(habit, currentLeaves, choice, currentSpecies, leafHues(habit, currentSpecies), lastLeafCivil));
    triggerHaptic('medium');
    playLeafPlant('full');
    setRebirthOpen(false);
  };

  const handleLeafAction = (date: string, action: RecordAction) => {
    if (!leafFor(habit.log[date]) && (action === 'pos' || action === 'minimal')) {
      setPlantingRequest({ date, kind: action === 'minimal' ? 'minimal' : 'full', token: Date.now() });
      return;
    }
    record(date, action);
  };

  return (
    <article className="min-w-0 wrap-anywhere">
      {!isDesktop && (
        <header className="mb-3 flex min-h-11 items-center gap-4">
          <button type="button" onClick={onOpenMobileList} aria-haspopup="dialog" className="inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-xl font-semibold tracking-tight text-[var(--ink)]">
            <span className="truncate">{habit.label}</span>
            <ChevronDown size={18} className="shrink-0 text-[var(--ink-soft)]" />
          </button>
          <div className="flex gap-2">
            <IconButton className={iconBtn} aria-pressed={habit.pinnedInHoy} onClick={onPin} aria-label={habit.pinnedInHoy ? 'Quitar de Hoy' : 'Mostrar en Hoy'}>
              <Pin size={17} className={habit.pinnedInHoy ? 'fill-current text-[var(--accent)]' : ''} />
            </IconButton>
            <IconButton className={iconBtn} onClick={onEdit} aria-label="Editar árbol"><Pencil size={16} /></IconButton>
          </div>
        </header>
      )}

      <Canopy
        habit={habit}
        burningLeafDate={burningLeafDate}
        onSelectLeaf={(date, anchor) => setTarget({ date, anchor })}
        selectedRootId={selectedRootId}
        onSelectRoot={(id) => {
          setSectionTab('roots');
          setSelectedRootId((prev) => (prev === id ? undefined : id));
          document.getElementById(`root-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }}
        rootPulseKey={rootPulseKey}
        plantingRequest={plantingRequest}
        onPlantCommit={(date, kind, slotId) => { setPlantingRequest(null); record(date, { leaf: kind, slotId }); }}
        onPlantCancel={() => setPlantingRequest(null)}
        onRequestRebirth={() => setRebirthOpen(true)}
      />

      <WeeklyQuotaStrip
        quota={quota}
        accentColor={color(habit, 'full')}
        habitPaused={habit.paused}
        recentBurn={recentBurn}
        onDismissBurn={dismissBurn}
        onOpenHistory={() => setSectionTab('history')}
        onChangeTarget={(weeklyTarget) => update({ weeklyTarget })}
        onTogglePauseWeek={() => update({ pausedWeekStart: quota.isWeekPaused ? null : quota.weekStart })}
      />

      <section aria-label="Registrar hoja" className="mt-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {sownToday ? (
            <p className="text-center text-xs text-[var(--ink-soft)]">
              Tu nuevo brote ya está listo. Mañana podrás plantar su primera hoja.
            </p>
          ) : (
            <LeafActions habit={habit} record={(action) => handleLeafAction(today, action)} />
          )}
          <button
            type="button"
            onClick={(e) => setTarget({ anchor: e.currentTarget })}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <CalendarDays size={14} aria-hidden="true" />
            <span>Otro día</span>
          </button>
        </div>

        {!sownToday && (
          <QuickLeafNote
            key={today + String(habit.pendingReviews?.[today])}
            habit={habit}
            record={(action) => record(today, action)}
          />
        )}

        {!todayLeaf && (success || habit.minimalDefinition) && (
          <p className="text-center text-xs text-[var(--ink-soft)]">
            {success && <span>Completa: {success}</span>}
            {success && habit.minimalDefinition && <span className="mx-2 text-[var(--line)]">|</span>}
            {habit.minimalDefinition && <span>Mínima: {habit.minimalDefinition}</span>}
          </p>
        )}

        {!todayLeaf && !sownToday && (
          <div className="flex justify-center">
            <Button type="button" onClick={() => setBridgeOpen(true)} className="inline-flex min-h-9 items-center justify-center rounded-full px-3.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]">
              Me cuesta empezar
            </Button>
          </div>
        )}
      </section>

      {trainingLinkLabel && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-3 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Dumbbell size={14} className="shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
            <span className="font-medium text-[var(--ink)]">Conectado con Entreno</span>
            <span className="truncate text-[var(--ink-soft)]">{trainingLinkLabel}</span>
          </div>
          {onGoToTraining && (
            <button type="button" onClick={onGoToTraining} className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)]">
              <span>Entrenar hoy</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <section aria-label="Raíces e historial" className="mt-4 border-t border-[var(--line)] pt-4">
        <div className="mx-auto max-w-64" data-no-swipe="true">
          <SegmentedSubTabs
            items={[{ id: 'roots', label: 'Raíces' }, { id: 'history', label: 'Historial' }] as const}
            active={sectionTab}
            onChange={setSectionTab}
            layoutId={`habit-detail-tab-${habit.id}`}
            ariaLabel="Detalle del árbol"
          />
        </div>
        {sectionTab === 'roots' ? (
          <Roots
            habit={habit} ai={ai} roots={habit.roots ?? []}
            selectedRootId={selectedRootId} onSelectRoot={setSelectedRootId}
            onSaveContextNote={(contextNote) => update({ contextNote })}
            save={(roots, friction) => {
              const prevWorking = new Set((habit.roots ?? []).filter((r) => r.status === 'working').map((r) => r.id));
              if (roots.length > (habit.roots?.length ?? 0) || roots.some((r) => r.status === 'working' && !prevWorking.has(r.id))) setRootPulseKey((n) => n + 1);
              update({ roots });
              if (friction) record(today, { friction });
            }}
          />
        ) : (
          <HabitHistoryPanel habit={habit} onOpenLeaf={setTarget} />
        )}
      </section>

      {target && <LeafEditPopover key={target.date ?? target.defaultCivilDate ?? 'new'} habit={habit} target={target} onClose={() => setTarget(undefined)} record={record} />}

      <AnimatePresence>
        {rebirthOpen && (
          <RebirthSheet
            habit={habit} leafCount={growth.structuralTotal} generationNumber={growth.generationNumber}
            totalHistoricalLeaves={totalLeaves} close={() => setRebirthOpen(false)} sow={handleSowNextGeneration}
          />
        )}
      </AnimatePresence>
      {bridgeOpen && (
        <Suspense fallback={null}>
          <StartBridgeSheet
            open={bridgeOpen} habit={habit} ai={ai} onClose={() => setBridgeOpen(false)}
            onUpdateAnchors={(anchors) => update(anchors)} onRecordLeaf={(leaf) => record(today, leaf)}
            onSaveFrictionRoot={(text) => {
              const nextRoot = createRoot('friction', text);
              setRootPulseKey((n) => n + 1);
              update({ roots: [...(habit.roots ?? []), nextRoot] });
              record(today, { friction: nextRoot.text });
            }}
          />
        </Suspense>
      )}
    </article>
  );
}
