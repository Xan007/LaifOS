// Imported by the local browser runner only, never by the production shell.
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MotionConfig } from 'motion/react';
import { frame } from '../../src/features/entities/canvas';
import { DEFAULT_USER_SETTINGS, computeMuscleReadiness } from '@laifos/core';
import { buildTrainingLabSeed } from '../../src/mocks/trainingLabSeed';
import { plans, pending } from '../../src/features/plans/mocks/plans';
import { INITIAL_ENTRIES } from '../../src/features/journal/mocks/entries';
import { DEMO_THOUGHTS as thoughts } from '../../src/features/journal/thoughts/mocks/thoughts';
import { INITIAL_HABITS as habits } from '../../src/features/habits/mocks/habits';
import { exampleClasses as classes } from '../../src/features/university/mocks/schedule';
import { demo } from '../../src/features/compras/mocks/demo';
import '../../src/features/training/training.css';
import '../../src/features/plans/plans.css';
import '../../src/features/compras/shopping.css';

import { VaultContext } from '../../src/features/vault/vaultAccess';

const modules = import.meta.glob(['../../src/{features,components}/**/*.tsx', '!../../src/**/*.test.tsx']);
const entries = INITIAL_ENTRIES.map((entry) => ({
  ...entry,
  day: entry.date,
  content: { plainText: entry.title, doc: { type: 'doc', content: [] } },
}));
const cases = [];
const noop = () => {};
const common = { open: true, onClose: noop, close: noop, save: noop, onSave: noop, onChange: noop };
function group(area, defaults = {}) {
  return (component, props = {}, variant = '', trigger = '') => {
    const [path, name = path.split('/').at(-1)] = component.split('#');
    const file = '../../src/' + area + '/' + path + '.tsx';
    cases.push({ id: name + variant, file, name, props: { ...common, ...defaults, ...props }, trigger });
  };
}
const seed = buildTrainingLabSeed();
const { exercises, sessions, templates, settings, timers, feelLogs } = seed;
const muscleMap = computeMuscleReadiness(sessions, exercises, feelLogs);
const template = templates[0];
const muscle = Object.keys(muscleMap)[0];
const ai = { hasConfiguredModel: true, modelSummary: 'Principal → Respaldo → Otro proveedor', runChat: noop };
const tr = group('features/training', { exercises, settings, sessions, muscleMap });
tr('ActiveExercisePickerSheet', { onQuickCreate: noop });
tr('ExerciseEditorSheet', { allExercises: exercises, ai, exercise: null }, 'New');
tr('ExerciseEditorSheet', { allExercises: exercises, ai, exercise: exercises[0], onDelete: noop }, 'Edit');
tr('RoutineBuilderSheet', { template: null, nextOrderIndex: 0 }, 'New');
tr('RoutineBuilderSheet', { template, nextOrderIndex: 1, onDelete: noop }, 'Edit');
tr('GentleDaySheet');
tr('MuscleFeelSheet', { muscle, readiness: muscleMap[muscle] });
tr('QuickSessionSheet');
tr('TimerSetupSheet', { savedTimers: timers });
tr('TimerSetupSheet', { savedTimers: [] }, 'Empty');
tr('TodayEquipmentSheet', { value: null });
tr('TodaySwapSheet', { template, todayEquipment: null, overrides: {} });
for (const mode of ['adapt', 'rotation', 'wiki']) tr('TrainingAiSheet', { mode, template, ai }, mode);
tr('TrainingConfirmDeleteSheet', {
  spec: {
    title: 'Eliminar rutina',
    description: 'Se conservará el historial de sesiones.',
    confirmLabel: 'Eliminar',
    onConfirm: noop,
  },
});
tr('TrainingHistorySheet');
tr('TrainingHistorySheet', { sessions: [] }, 'Empty');
tr('WarmupEditorSheet', { template });
tr('WarmupEditorSheet', { template: null }, 'Global');
tr('WorkoutCheck', { template, equipment: null });
tr('WorkoutExitSheet', { completedCount: 2, totalSetsCount: 5 });
tr('WorkoutExitSheet', { completedCount: 0, totalSetsCount: 5 }, 'Empty');
for (const mode of ['voice', 'muted', 'beeps']) {
  tr(
    'WorkoutVoicePopover',
    { prefs: { mode, volume: 0.7, secPerRep: 3 }, engineLabel: 'Voz del dispositivo' },
    mode,
    'button',
  );
}
for (const section of ['routines', 'exercises', 'notes']) {
  tr(
    'TrainingShellChrome#TrainingMobileSheet',
    { store: { ...seed, muscleMap, nextSession: { template }, wikiNotes: [] }, section },
    section,
  );
}
const pl = group('features/plans');
pl('NewPlan', { initial: plans[0] });
pl('Settings', { initial: plans[1], remove: noop, resize: noop });
pl('Settings', { initial: { ...plans[0], finish: 'matte' } }, 'Matte');
pl('PlanScheduleSheet');
pl('PlanScheduleSheet', { value: { start: '2026-01-01', repeat: { kind: 'weekdays', days: [1, 3] } } }, 'Weekly');
pl('TaskRaffleSheet', { todos: pending, today: '2026-01-02' });
pl('TodoEditSheet', { item: pending[0] });
pl('TodoEditSheet', { item: pending[0], creating: true }, 'New');
const journal = group('features/journal', { entry: entries[0], entries, emotions: [], demo: true });
journal('EntryDateModal', { date: '2026-01-02', createdAt: '2026-01-02T15:00:00Z' });
journal('TemplateModal');
journal('VaultJournalAiModal', {
  settings: DEFAULT_USER_SETTINGS,
  allEntries: entries,
  existingEmotions: [],
  hasConfiguredModel: true,
});
journal('DuplicateReviewModal', {
  groups: [{ keeper: entries[0], duplicates: [entries[1]], reason: 'identical' }],
});
journal('emotions/EmotionExplorerPopover');
journal('emotions/EmotionDetails', { label: 'Calma', unsure: false });
for (const mode of ['learn', 'help'])
  journal('emotions/EmotionGuideSheet', { mode, checks: [], situations: [], emotion: 'Calma' }, mode);
journal('map/EmotionMapModals#SessionSummaryModal', { text: 'Una tarde tranquila' });
journal('thoughts/CurrentMomentPicker', { thoughts });
journal('thoughts/ThoughtReadModal', { thought: thoughts[0] });
journal('thoughts/ThoughtActionsMenu#DeleteWritingSheet', { thought: thoughts[0] });
journal(
  'thoughts/ThoughtActionsMenu',
  { thought: thoughts[0], onTogglePin: noop, onDuplicate: noop, onDelete: noop },
  '',
  'button',
);
const habit = habits[0];
const garden = group('features/habits');
for (const initialKind of ['positive', 'negative', 'dual'])
  garden('HabitEditor', { initialKind, full: true }, initialKind);
garden('HabitEditor', { habit, full: true, remove: noop, pause: noop }, 'Edit');
garden('RebirthSheet', { habit, leafCount: 30, generationNumber: 2, totalHistoricalLeaves: 90 });
garden('StartBridgeSheet', { habit, ai });
garden('HabitsMobileSheet', { active: habits, paused: [] });
const other = group('features');
other('today/HabitTreeQuickModal', { habit, initialKind: 'positive' });
other('settings/ChangePasswordModal');
other('theme/AppearanceStudio');
for (const target of ['android', 'windows'])
  other('vault/screens/NativeDownloadModal', { target, os: target, setTarget: noop }, target);
other('university/ClassSlotSheet', { initial: { ...classes[0], title: '' }, existing: false });
other('university/ClassSlotSheet', { initial: classes[0], existing: true }, 'Edit');
other('university/CampusLinkSheet', { initial: { id: 'test', title: '', url: '' }, existing: false });
other('university/CampusMcpSheet', { campus: { classes, links: [] } });
other('university/ScheduleAsk', { classes });
for (const initial of ['room', 'plans', 'stack', 'jar', 'journal']) {
  other(
    'album/Album',
    { initial, data: () => ({ plans, tasks: { list: pending }, entries, leaves: 4, visit: noop }) },
    initial,
  );
}
const recipe = demo.data.groups[0];
const cook = group('features/compras/cook', {
  group: recipe,
  tracks: recipe.tracks,
  book: demo.data.book,
  timers: [],
  completedStepIds: [],
  scale: 1,
});
cook('CookAskSheet', { step: recipe.steps[0] });
cook('CookOverviewSheet', { currentStepId: recipe.steps[0].id, now: Date.now() });
cook('CookSwapSheet', { items: recipe.items, activeSwaps: [] });
cook('CookTimersBar#CustomTimerSheet', { defaultLabel: recipe.steps[0].title });
for (const panel of [
  'Moneda',
  'Grupos y recetas',
  'Libro de precios',
  'Ofertas',
  'Buzón de Gemini',
  'Receta / IA',
  'Comparar productos',
]) {
  other('compras/ShoppingSheets', { ...demo, controls: demo, panel, text: '', name: '', offline: true }, panel);
}
const ui = group('components/ui');
for (const mode of ['inline-gif', 'sticker', 'cover', 'inline-image'])
  ui('MediaPickerModal', { mode, onSelect: noop }, mode);

tr('SharedVideoInboxSheet', {
  templates,
  wikiNotes: [],
  shared: { title: 'Entreno', platform: 'youtube', url: '' },
});
tr('TrainingRoutineMenu', { template, strengthCount: 3, todayEquipment: null }, '', 'button');
other('today/MyBaseSheet');
other('today/BlockPicker', { timer: { tasks: pending, recent: [] } });
other('entities/CopyDrawing', { t: { state: 'idle', art: frame().art, book: {} } }, '', 'button');
journal('HistoryFilters', {
  state: { filtersOpen: true, filterTemplates: [], filteredResults: entries, activeFilterCount: 0 },
});
for (const [panel, props] of [
  ['Borrar receta o grupo', { pendingDeleteGroup: recipe }],
  ['Vaciar lista', {}],
  ['Guardar como grupo', {}],
  ['Finalizar compra', {}],
  ['Editar grupo', { group: recipe }],
  ['Producto', { product: demo.data.book[0] }],
  ['Ingredientes', { viewingGroup: { group: recipe, tab: 'ingredients' } }],
  ['Pasos', { viewingGroup: { group: recipe, tab: 'steps' } }],
]) {
  other(
    'compras/ShoppingSheets',
    { ...demo, controls: demo, panel, text: '', name: '', offline: true, ...props },
    panel,
  );
}

for (const remove of [true, false]) {
  other(
    'chat/ThreadSheet',
    { action: { item: { title: 'Una tarde tranquila' }, remove }, chat: {} },
    remove ? 'Delete' : 'Edit',
  );
}
journal('JournalHistoryDrawer', { children: entries.map((entry) => h('p', { key: entry.id }, entry.title)) });
tr('MuscleFeelPopover', { selection: { muscle, x: 120, y: 210 }, readiness: muscleMap[muscle] });
journal('thoughts/CurrentMomentPicker', { thoughts, initialAiOpen: true }, 'Ai');
pl(
  'Settings',
  {
    initial: {
      ...plans[0],
      title: 'Una meta con un nombre muy largo para probar la vista previa en una pantalla pequeña',
    },
  },
  'Long',
);
other('sync/DeviceLink', { serverUrl: location.origin, accountKey: 'demo' }, '', 'button');
garden('LeafEditPopover#LeafRegister', { habit, target: { anchor: document.body }, open: noop, record: noop });
export const names = cases.map((c) => c.id);
let root;
export async function renderCase(index) {
  if (!location.pathname.startsWith('/dev/ui')) throw Error('Only available in the demo');
  root?.unmount();
  root = undefined;
  let host = document.getElementById('fixture');
  if (!host) {
    host = document.createElement('div');
    host.id = 'fixture';
    host.style.cssText = 'position:fixed;top:0;right:12px;z-index:60';
    document.body.append(host);
    document.getElementById('root').style.display = 'none';
  }
  const { name, file, props, trigger } = cases[index];
  const Component = (await modules[file]())[name];
  if (!Component) throw Error('Missing export ' + name);
  root = createRoot(host);
  const child = h(Component, props);
  const vault = { phrases: [], boundaries: [], settings: DEFAULT_USER_SETTINGS };
  const wrapped = ['MyBaseSheet', 'BlockPicker'].includes(name) ? h(VaultContext, { value: vault }, child) : child;
  flushSync(() => root.render(h(MotionConfig, { reducedMotion: 'always' }, wrapped)));
  if (trigger) host.querySelector(trigger)?.click();
}
