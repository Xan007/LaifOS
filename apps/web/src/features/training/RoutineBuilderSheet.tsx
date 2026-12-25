import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Search } from 'lucide-react';
import {
  createMobilityPresetData, getSupersetGroups, isLinkedWithNext,
  linkExerciseWithNext, normalizeSupersetGroups, unlinkExercise,
  type CalisthenicsExercise, type MobilityPresetId, type TrainingMediaLink,
  type WorkoutKind, type WorkoutTemplate, type WorkoutTemplateExercise,
} from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { MediaLinksField } from './MediaLinksField';
import { MobilityPresetPicker } from './MobilityPresetPicker';
import { RoutineExerciseRow } from './RoutineExerciseRow';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { TrainingSheet } from './TrainingSheet';

export function RoutineBuilderSheet({
  template, exercises, nextOrderIndex, initialMediaLinks = [], initialTitle = '',
  onSave, onDelete, onOpenWarmup, onQuickCreateExercise, onEnsureExercises, onOpenAiRotation, onClose,
}: {
  template?: WorkoutTemplate | null;
  exercises: readonly CalisthenicsExercise[];
  nextOrderIndex: number;
  initialMediaLinks?: TrainingMediaLink[];
  initialTitle?: string;
  onSave: (tpl: WorkoutTemplate) => void;
  onDelete?: (id: string) => void;
  onOpenWarmup?: (tpl: WorkoutTemplate) => void;
  onQuickCreateExercise: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
  onEnsureExercises?: (list: readonly CalisthenicsExercise[]) => void;
  onOpenAiRotation?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(template?.name ?? initialTitle);
  const [kind, setKind] = useState<WorkoutKind>(template?.kind ?? 'strength');
  const [executionStyle, setExecutionStyle] = useState<'sets' | 'circuit'>(template?.executionStyle ?? 'sets');
  const [notes, setNotes] = useState(template?.notes ?? '');
  const [mediaLinks, setMediaLinks] = useState<TrainingMediaLink[]>(template?.mediaLinks ?? initialMediaLinks);
  const [items, setItems] = useState<WorkoutTemplateExercise[]>(template?.exercises ?? []);
  const [pendingExercises, setPendingExercises] = useState<CalisthenicsExercise[]>([]);
  const [query, setQuery] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isMobility = kind === 'mobility';

  const exById = useMemo(() => {
    const map = new Map<string, CalisthenicsExercise>();
    for (const e of exercises) map.set(e.id, e);
    for (const e of pendingExercises) map.set(e.id, e);
    return map;
  }, [exercises, pendingExercises]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && items.length > 0) return [];
    const pool = isMobility
      ? [...exercises].sort((a, b) => Number(b.pattern === 'mobility') - Number(a.pattern === 'mobility'))
      : exercises;
    const list = q ? pool.filter((e) => e.name.toLowerCase().includes(q)) : pool;
    return list.slice(0, q ? 6 : 4);
  }, [exercises, query, items.length, isMobility]);

  const exactExists = query.trim()
    ? exercises.some((e) => e.name.toLowerCase() === query.trim().toLowerCase())
    : true;

  const appendExercise = (ex: CalisthenicsExercise) => {
    triggerHaptic('selection');
    setItems((prev) => [
      ...prev,
      isMobility
        ? { exerciseId: ex.id, targetSets: 1, targetRepsOrSec: 45, restSeconds: 5 }
        : { exerciseId: ex.id, targetSets: 3, targetRepsOrSec: ex.mode === 'hold' ? 30 : 8, restSeconds: ex.mode === 'hold' ? 60 : 90 },
    ]);
    setQuery('');
  };

  const applyMobilityPreset = (presetId: MobilityPresetId) => {
    triggerHaptic('selection');
    const data = createMobilityPresetData(presetId, new Date().toISOString(), nextOrderIndex);
    setPendingExercises((prev) => [...prev, ...data.exercises]);
    setName(data.template.name); setNotes(data.template.notes ?? ''); setItems(data.template.exercises);
  };

  const updateItem = (idx: number, patch: Partial<WorkoutTemplateExercise>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const groupMap = useMemo(() => getSupersetGroups(items), [items]);

  const moveItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    triggerHaptic('selection');
    setItems((prev) => {
      const copy = [...prev]; const [moved] = copy.splice(idx, 1); copy.splice(nextIdx, 0, moved!);
      return normalizeSupersetGroups(copy);
    });
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    if (pendingExercises.length > 0 && onEnsureExercises) onEnsureExercises(pendingExercises);
    const now = new Date().toISOString();
    onSave({
      id: template?.id ?? crypto.randomUUID(),
      name: cleanName,
      kind,
      orderIndex: template?.orderIndex ?? nextOrderIndex,
      exercises: isMobility
        ? items.map((it) => ({ ...it, targetSets: 1, restSeconds: Math.min(30, it.restSeconds || 5) }))
        : items,
      notes: notes.trim() || undefined,
      mediaLinks,
      executionStyle: isMobility ? 'circuit' : executionStyle,
      customWarmup: template?.customWarmup,
      warmupMode: template?.warmupMode,
      archived: false,
      createdAt: template?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    });
    onClose();
  };

  return (
    <>
      <TrainingSheet
        title={template ? 'Editar rutina' : 'Nueva rutina'}
        close={onClose}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            {template && onDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="cursor-pointer text-xs font-medium text-[var(--tr-muscle-pain)] hover:underline"
              >
                Borrar rutina
              </button>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="quiet" onClick={onClose}>Cancelar</Button>
              <Button type="button" variant="primary" disabled={!name.trim()} onClick={handleSave}>Guardar</Button>
            </div>
          </div>
        }
      >
        <div className="training-scope space-y-4">
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isMobility ? 'Nombre (ej. Movilidad suave)' : 'Nombre de la rutina'}
            className="w-full border-b border-[var(--line)] bg-transparent px-0 py-2 text-lg font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-xs">
                {([['strength', 'Fuerza'], ['mobility', 'Movilidad']] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { triggerHaptic('selection'); setKind(id); }}
                    className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                      kind === id ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
                    }`}
                  >
                    {kind === id && (
                      <motion.span layoutId="routine-kind-pill" transition={SPRING_TACTILE} className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]" />
                    )}
                    {label}
                  </button>
                ))}
              </div>
              {!isMobility && (
                <div className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-xs">
                  {([['sets', 'Por ejercicio'], ['circuit', 'Rotando']] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => { triggerHaptic('selection'); setExecutionStyle(id); }}
                      className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                        executionStyle === id ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'
                      }`}
                    >
                      {executionStyle === id && (
                        <motion.span layoutId="routine-style-pill" transition={SPRING_TACTILE} className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]" />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {template && !isMobility && onOpenWarmup && (
              <button
                type="button"
                onClick={() => onOpenWarmup(template)}
                className="cursor-pointer text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline"
              >
                Editar calentamiento
              </button>
            )}
          </div>

          {isMobility && <MobilityPresetPicker onPick={applyMobilityPreset} />}

          {items.length > 0 && (
            <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {items.map((item, idx) => (
                <RoutineExerciseRow
                  key={`${item.exerciseId}-${idx}`}
                  item={item}
                  exercise={exById.get(item.exerciseId)}
                  index={idx}
                  total={items.length}
                  isMobility={isMobility}
                  groupInfo={groupMap.get(idx)}
                  linkedWithNext={isLinkedWithNext(items, idx)}
                  onUpdate={(patch) => updateItem(idx, patch)}
                  onMove={(dir) => moveItem(idx, dir)}
                  onLinkNext={() => setItems((prev) => linkExerciseWithNext(prev, idx))}
                  onUnlink={() => setItems((prev) => unlinkExercise(prev, idx))}
                  onRemove={() => setItems((prev) => normalizeSupersetGroups(prev.filter((_, i) => i !== idx)))}
                />
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isMobility ? 'Añadir postura o movimiento...' : 'Añadir ejercicio...'}
                className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>

            {(matches.length > 0 || (query.trim() && !exactExists)) && (
              <div className="flex flex-wrap gap-1.5">
                {matches.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => appendExercise(ex)}
                    className="tr-press inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                  >
                    <Plus size={12} /> {ex.name}
                  </button>
                ))}
                {query.trim() && !exactExists && (
                  <button
                    type="button"
                    onClick={() => appendExercise(onQuickCreateExercise(query.trim(), kind))}
                    className="tr-press inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)]"
                  >
                    <Plus size={12} /> Crear "{query.trim()}"
                  </button>
                )}
              </div>
            )}
          </div>

          <details
            className="tr-disclosure border-t border-[var(--line)] pt-3"
            open={mediaLinks.length > 0 || Boolean(notes)}
          >
            <summary className="cursor-pointer text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
              + Más detalles
            </summary>
            <div className="mt-3 space-y-4">
              <MediaLinksField links={mediaLinks} onChange={setMediaLinks} label="Videos" />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Nota breve (opcional)"
                className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
              {onOpenAiRotation && !template && !isMobility && (
                <button type="button" onClick={onOpenAiRotation} className="cursor-pointer text-xs text-[var(--accent)] hover:underline">
                  Armar rotación con IA
                </button>
              )}
            </div>
          </details>
        </div>
      </TrainingSheet>

      <TrainingConfirmDeleteSheet
        spec={
          confirmDeleteOpen && template && onDelete
            ? {
                title: '¿Borrar esta rutina?',
                description: `Se eliminará "${template.name}". Tu historial de sesiones guardadas se mantiene intacto.`,
                confirmLabel: 'Borrar rutina',
                onConfirm: () => { onDelete(template.id); onClose(); },
              }
            : null
        }
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
