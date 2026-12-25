import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import type {
  CalisthenicsExercise,
  TrainingMediaLink,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { MediaLinksField } from './MediaLinksField';

export function RoutineBuilderSheet({
  template,
  exercises,
  nextOrderIndex,
  initialMediaLinks = [],
  initialTitle = '',
  onSave,
  onDelete,
  onQuickCreateExercise,
  onOpenAiRotation,
  onClose,
}: {
  template?: WorkoutTemplate | null;
  exercises: readonly CalisthenicsExercise[];
  nextOrderIndex: number;
  initialMediaLinks?: TrainingMediaLink[];
  initialTitle?: string;
  onSave: (tpl: WorkoutTemplate) => void;
  onDelete?: (id: string) => void;
  onQuickCreateExercise: (name: string) => CalisthenicsExercise;
  onOpenAiRotation?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(template?.name ?? initialTitle);
  const [executionStyle, setExecutionStyle] = useState<'sets' | 'circuit'>(template?.executionStyle ?? 'sets');
  const [notes, setNotes] = useState(template?.notes ?? '');
  const [mediaLinks, setMediaLinks] = useState<TrainingMediaLink[]>(template?.mediaLinks ?? initialMediaLinks);
  const [items, setItems] = useState<WorkoutTemplateExercise[]>(template?.exercises ?? []);
  const [query, setQuery] = useState('');

  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? exercises.filter((e) => e.name.toLowerCase().includes(q)) : exercises;
    return list.slice(0, 6);
  }, [exercises, query]);

  const exactExists = query.trim()
    ? exercises.some((e) => e.name.toLowerCase() === query.trim().toLowerCase())
    : true;

  const appendExercise = (ex: CalisthenicsExercise) => {
    setItems((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        targetSets: 3,
        targetRepsOrSec: ex.mode === 'hold' ? 30 : 8,
        restSeconds: ex.mode === 'hold' ? 60 : 90,
      },
    ]);
    setQuery('');
  };

  const updateItem = (idx: number, patch: Partial<WorkoutTemplateExercise>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved!);
      return copy;
    });
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const now = new Date().toISOString();
    onSave({
      id: template?.id ?? crypto.randomUUID(),
      name: cleanName,
      orderIndex: template?.orderIndex ?? nextOrderIndex,
      exercises: items,
      notes: notes.trim() || undefined,
      mediaLinks,
      executionStyle,
      archived: false,
      createdAt: template?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    });
    onClose();
  };

  return (
    <TrainingSheet
      title={template ? 'Editar rutina' : 'Nueva rutina'}
      close={onClose}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {template && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(template.id);
                onClose();
              }}
              className="cursor-pointer text-xs text-[var(--tr-muscle-pain)] hover:underline"
            >
              Eliminar rutina
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="button" variant="primary" disabled={!name.trim()} onClick={handleSave}>
              Guardar
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <Input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre de la rutina"
          className="w-full border-b border-[var(--line)] bg-transparent px-0 py-2 text-lg font-medium text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none"
        />

        <div className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-xs">
          {([['sets', 'Por series'], ['circuit', 'Por tiempo (circuito)']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setExecutionStyle(id)} className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors ${executionStyle === id ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)]'}`}>
              {executionStyle === id && <motion.span layoutId="routine-style-pill" transition={SPRING_TACTILE} className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]" />}
              {label}
            </button>
          ))}
        </div>

        {/* Instant search to add exercises (zero native select) */}
        <div className="space-y-2">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar o crear ejercicio para añadir..."
              className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {matches.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => appendExercise(ex)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
              >
                <Plus size={12} /> {ex.name}
              </button>
            ))}
            {query.trim() && !exactExists && (
              <button
                type="button"
                onClick={() => appendExercise(onQuickCreateExercise(query.trim()))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)]"
              >
                <Plus size={12} /> Crear y añadir "{query.trim()}"
              </button>
            )}
          </div>
        </div>

        {/* Added exercises with inline 3 × 8 controls */}
        {items.length > 0 && (
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {items.map((item, idx) => {
              const ex = exById.get(item.exerciseId);
              const isHold = ex?.mode === 'hold';
              return (
                <motion.li
                  layout="position"
                  transition={SPRING_TACTILE}
                  key={`${item.exerciseId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--ink)]">
                    {ex?.name ?? 'Ejercicio'}
                  </span>
                  <div className="flex items-center gap-1.5 text-xs">
                    <input
                      type="number"
                      aria-label="Series"
                      min={1}
                      max={20}
                      value={item.targetSets}
                      onChange={(e) => updateItem(idx, { targetSets: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-11 rounded-lg bg-[var(--bg-inset)] px-1.5 py-1 text-center text-sm tabular-nums text-[var(--ink)]"
                    />
                    <span className="text-[var(--ink-faint)]">×</span>
                    <input
                      type="number"
                      aria-label={isHold ? 'Segundos' : 'Repeticiones'}
                      min={1}
                      max={600}
                      value={item.targetRepsOrSec}
                      onChange={(e) => updateItem(idx, { targetRepsOrSec: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-12 rounded-lg bg-[var(--bg-inset)] px-1.5 py-1 text-center text-sm tabular-nums text-[var(--ink)]"
                    />
                    <span className="w-4 text-[10px] text-[var(--ink-faint)]">{isHold ? 's' : ''}</span>
                    <button
                      type="button"
                      aria-label="Subir"
                      onClick={() => moveItem(idx, -1)}
                      className="cursor-pointer rounded-full p-1 text-[var(--ink-faint)] hover:text-[var(--ink)]"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label="Bajar"
                      onClick={() => moveItem(idx, 1)}
                      className="cursor-pointer rounded-full p-1 text-[var(--ink-faint)] hover:text-[var(--ink)]"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label="Quitar"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="cursor-pointer rounded-full p-1 text-[var(--ink-faint)] hover:text-[var(--tr-muscle-pain)]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        )}

        {/* Progressive disclosure footer */}
        <div className="space-y-3 border-t border-[var(--line)] pt-3">
          <details open={mediaLinks.length > 0}>
            <summary className="cursor-pointer text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              + Agregar video de rutina (IG, TikTok, YT)
            </summary>
            <div className="pt-3">
              <MediaLinksField links={mediaLinks} onChange={setMediaLinks} label="Videos de la rutina" />
            </div>
          </details>

          <details open={Boolean(notes)}>
            <summary className="cursor-pointer text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
              + Notas o calentamiento
            </summary>
            <div className="pt-2">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Qué recordar antes o durante esta rutina"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </details>

          {onOpenAiRotation && !template && (
            <button
              type="button"
              onClick={onOpenAiRotation}
              className="cursor-pointer text-xs text-[var(--accent)] hover:underline"
            >
              Armar con IA
            </button>
          )}
        </div>
      </div>
    </TrainingSheet>
  );
}
