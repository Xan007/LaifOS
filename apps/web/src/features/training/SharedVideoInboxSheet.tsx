import { useState } from 'react';
import { ArrowLeft, BookOpen, Dumbbell, ListChecks, Plus } from 'lucide-react';
import {
  platformLabelEs,
  type CalisthenicsExercise,
  type TrainingMediaLink,
  type TrainingWikiNote,
  type WorkoutTemplate,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button } from '../../components/ui/Controls';
import { VideoReferenceCard } from './VideoReferenceCard';
import type { SharedTrainingLink } from './types';

type TargetKind = 'exercise' | 'routine' | 'wiki' | null;

export function SharedVideoInboxSheet({
  shared,
  exercises,
  templates,
  wikiNotes,
  onAttachToExisting,
  onCreateNew,
  onClose,
}: {
  shared: SharedTrainingLink;
  exercises: readonly CalisthenicsExercise[];
  templates: readonly WorkoutTemplate[];
  wikiNotes: readonly TrainingWikiNote[];
  onAttachToExisting: (kind: 'exercise' | 'routine' | 'wiki', targetId: string, link: TrainingMediaLink) => void;
  onCreateNew: (kind: 'exercise' | 'routine' | 'wiki', link: TrainingMediaLink, title: string) => void;
  onClose: () => void;
}) {
  const [picking, setPicking] = useState<TargetKind>(null);
  const mediaLink: TrainingMediaLink = {
    id: crypto.randomUUID(),
    url: shared.url,
    platform: shared.platform,
    title: shared.title || platformLabelEs(shared.platform),
  };

  const items =
    picking === 'exercise'
      ? exercises.map((e) => ({ id: e.id, label: e.name }))
      : picking === 'routine'
        ? templates.map((t) => ({ id: t.id, label: t.name }))
        : picking === 'wiki'
          ? wikiNotes.map((n) => ({ id: n.id, label: n.title }))
          : [];

  return (
    <TrainingSheet title={`Enlace de ${platformLabelEs(shared.platform)}`} close={onClose} size="md">
      <div className="space-y-4">
        <VideoReferenceCard link={mediaLink} defaultExpanded />

        {!picking ? (
          <div className="grid gap-2">
            <Button
              type="button"
              onClick={() => setPicking('exercise')}
              className="flex min-h-12 w-full items-center justify-start gap-3 rounded-2xl bg-[var(--bg-inset)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
            >
              <Dumbbell size={16} className="text-[var(--accent)]" />
              Guardar en un ejercicio
            </Button>
            <Button
              type="button"
              onClick={() => setPicking('routine')}
              className="flex min-h-12 w-full items-center justify-start gap-3 rounded-2xl bg-[var(--bg-inset)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
            >
              <ListChecks size={16} className="text-[var(--accent)]" />
              Guardar en una rutina
            </Button>
            <Button
              type="button"
              onClick={() => setPicking('wiki')}
              className="flex min-h-12 w-full items-center justify-start gap-3 rounded-2xl bg-[var(--bg-inset)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
            >
              <BookOpen size={16} className="text-[var(--accent)]" />
              Guardar en Apuntes
            </Button>
          </div>
        ) : (
          <div className="space-y-2 border-t border-[var(--line)] pt-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPicking(null)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                <span>Volver</span>
              </button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onCreateNew(picking, mediaLink, shared.title ?? '');
                  onClose();
                }}
                className="inline-flex items-center gap-1 whitespace-nowrap px-3 py-1.5 text-xs"
              >
                <Plus size={13} /> Crear nuevo
              </Button>
            </div>
            {items.length > 0 && (
              <ul className="max-h-48 divide-y divide-[var(--line)] overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onAttachToExisting(picking, item.id, mediaLink);
                        onClose();
                      }}
                      className="flex min-h-10 w-full cursor-pointer items-center justify-between px-1 py-2 text-left text-sm text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="shrink-0 text-xs text-[var(--ink-faint)]">Añadir</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </TrainingSheet>
  );
}
