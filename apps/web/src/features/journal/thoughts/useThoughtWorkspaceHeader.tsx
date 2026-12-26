import { Focus, Plus } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { Button, Chip, IconButton } from '../../../components/ui/Controls';
import { useWorkspaceHeader } from '../../../components/layout/WorkspaceHeaderContext';
import { ThoughtActionsMenu } from './ThoughtActionsMenu';
import { getThoughtHeadline } from './thoughtContent';

export function useThoughtWorkspaceHeader({
  modeKind,
  activeThought,
  writeTitle,
  writeSaveState,
  showFormat,
  focusMode,
  onToggleFormat,
  onToggleFocus,
  onNavigateToEntries,
  onGoList,
  onOpenWrite,
  onFinishWrite,
  onTogglePin,
  onDuplicate,
  onDelete,
}: {
  modeKind: 'list' | 'read' | 'write';
  activeThought: Thought | null;
  writeTitle: string;
  writeSaveState: 'idle' | 'saving' | 'saved';
  showFormat: boolean;
  focusMode: boolean;
  onToggleFormat: () => void;
  onToggleFocus: () => void;
  onNavigateToEntries?: () => void;
  onGoList: () => void;
  onOpenWrite: (id?: string) => void;
  onFinishWrite: () => void;
  onTogglePin: (thought: Thought) => void | Promise<void>;
  onDuplicate: (thought: Thought) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const focusToggleButton = (
    <IconButton
      type="button"
      aria-label={focusMode ? 'Salir de enfoque' : 'Modo enfoque'}
      aria-pressed={focusMode}
      title={focusMode ? 'Salir de enfoque' : 'Modo enfoque'}
      onClick={onToggleFocus}
      className={`inline-flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
        focusMode
          ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
          : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
      }`}
    >
      <Focus size={14} />
    </IconButton>
  );

  useWorkspaceHeader(
    modeKind === 'read' && activeThought
      ? {
          breadcrumbs: [
            { id: 'journal', label: 'Diario', onClick: onNavigateToEntries },
            { id: 'thoughts', label: 'Escritos', onClick: onGoList },
            { id: activeThought.id, label: getThoughtHeadline(activeThought, 42) },
          ],
          actions: (
            <>
              <Button
                type="button"
                variant="quiet"
                onClick={() => onOpenWrite(activeThought.id)}
                className="h-8 px-3 text-xs"
              >
                Editar
              </Button>
              {focusToggleButton}
              <ThoughtActionsMenu
                thought={activeThought}
                onTogglePin={onTogglePin}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
              />
            </>
          ),
        }
      : modeKind === 'write'
        ? {
            breadcrumbs: [
              { id: 'journal', label: 'Diario', onClick: onNavigateToEntries },
              { id: 'thoughts', label: 'Escritos', onClick: onGoList },
              { id: 'write-thought', label: writeTitle.trim() || 'Nuevo escrito' },
            ],
            actions: (
              <>
                {writeSaveState !== 'idle' && (
                  <span className="text-xs text-[var(--ink-faint)]" aria-live="polite">
                    {writeSaveState === 'saving' ? 'Guardando…' : 'Guardado'}
                  </span>
                )}
                <Chip
                  type="button"
                  onClick={onToggleFormat}
                  aria-label="Formato de texto"
                  aria-pressed={showFormat}
                  className={`inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-semibold transition-colors ${
                    showFormat
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
                  }`}
                >
                  Aa
                </Chip>
                {focusToggleButton}
                <Button
                  type="button"
                  variant="primary"
                  onClick={onFinishWrite}
                  className="inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium"
                >
                  Listo
                </Button>
              </>
            ),
          }
        : {
            breadcrumbs: [
              { id: 'journal', label: 'Diario', onClick: onNavigateToEntries },
              { id: 'thoughts', label: 'Escritos' },
            ],
            actions: (
              <Button
                type="button"
                variant="primary"
                onClick={() => onOpenWrite()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
              >
                <Plus size={14} /> Nuevo escrito
              </Button>
            ),
          },
  );
}
