import type {
  AdaptedWorkoutProposal,
  CalisthenicsExercise,
  RotationProposal,
  TrainingWikiNote,
  WikiDraftProposal,
  WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';

export function AdaptedResult({
  adapted,
  template,
  exercises,
  onStart,
}: {
  adapted: AdaptedWorkoutProposal;
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  onStart: (tpl: WorkoutTemplate) => void;
}) {
  const exById = new Map(exercises.map((e) => [e.id, e]));
  return (
    <div className="space-y-3 border-t border-[var(--line)] pt-3">
      <p className="text-sm text-[var(--ink)]">{adapted.summary}</p>
      <ul className="space-y-1.5 text-sm text-[var(--ink-soft)]">
        {adapted.exercises.map((item, i) => (
          <li key={i}>
            {exById.get(item.exerciseId)?.name ?? item.exerciseId} — {item.targetSets}x{item.targetRepsOrSec}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="primary"
        onClick={() =>
          onStart({
            ...template,
            name: `${template.name} (suave hoy)`,
            exercises: adapted.exercises,
            updatedAt: new Date().toISOString(),
          })
        }
        className="w-full rounded-xl py-2.5 text-sm font-medium"
      >
        Empezar versión de hoy
      </Button>
    </div>
  );
}

export function RotationResult({
  proposal,
  onApply,
}: {
  proposal: RotationProposal;
  onApply: (templates: WorkoutTemplate[]) => void;
}) {
  return (
    <div className="space-y-3 border-t border-[var(--line)] pt-3">
      <p className="text-sm text-[var(--ink)]">{proposal.summary}</p>
      <ul className="space-y-2 text-sm text-[var(--ink-soft)]">
        {proposal.templates.map((t, i) => (
          <li key={i}>
            <strong className="text-[var(--ink)]">{t.name}</strong> ({t.exercises.length} ejercicios)
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="primary"
        onClick={() => {
          const now = new Date().toISOString();
          onApply(
            proposal.templates.map((t, idx) => ({
              id: crypto.randomUUID(),
              name: t.name,
              orderIndex: idx,
              notes: t.notes,
              exercises: t.exercises,
              mediaLinks: [],
              archived: false,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
            })),
          );
        }}
        className="w-full rounded-xl py-2.5 text-sm font-medium"
      >
        Añadir a mi rotación
      </Button>
    </div>
  );
}

export function WikiDraftResult({
  draft,
  onSave,
}: {
  draft: WikiDraftProposal;
  onSave: (note: TrainingWikiNote) => void;
}) {
  return (
    <div className="space-y-3 border-t border-[var(--line)] pt-3">
      <p className="font-medium text-[var(--ink)]">{draft.title}</p>
      <p className="whitespace-pre-line text-sm text-[var(--ink-soft)]">{draft.content}</p>
      <Button
        type="button"
        variant="primary"
        onClick={() => {
          const now = new Date().toISOString();
          onSave({
            id: crypto.randomUUID(),
            title: draft.title,
            category: draft.category,
            content: draft.content,
            mediaLinks: [],
            pinned: false,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          });
        }}
        className="w-full rounded-xl py-2.5 text-sm font-medium"
      >
        Guardar en mi Wiki
      </Button>
    </div>
  );
}
