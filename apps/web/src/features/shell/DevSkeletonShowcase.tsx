import { useEffect, useState } from 'react';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { Skeleton, type SkeletonKind } from '../../components/ui/Skeleton';
import { SkeletonBar } from '../../components/ui/SkeletonViews';
import type { ViewId } from './navigation';

interface Preset {
  kind: SkeletonKind;
  label: string;
  aiLabel?: string;
}

const VIEW_PRESETS: Record<ViewId, readonly Preset[]> = {
  today: [
    { kind: 'today', label: 'Hoy' },
    { kind: 'ai-thinking', label: 'IA', aiLabel: 'Leyendo con calma…' },
  ],
  journal: [
    { kind: 'journal', label: 'Entradas' },
    { kind: 'thoughts', label: 'Escritos' },
    { kind: 'map', label: 'Mapa' },
    { kind: 'ai-thinking', label: 'Opinión IA', aiLabel: 'Leyendo tu entrada con calma…' },
  ],
  habits: [
    { kind: 'habits', label: 'Árboles' },
    { kind: 'training', label: 'Entreno' },
    { kind: 'ai-thinking', label: 'Coach IA', aiLabel: 'Buscando 2 ideas para tu caso…' },
  ],
  plans: [
    { kind: 'plans', label: 'Planes' },
    { kind: 'pending', label: 'Pendientes' },
    { kind: 'shopping', label: 'Compras' },
    { kind: 'off-search', label: 'Búsqueda OFF' },
    { kind: 'offers', label: 'Ofertas' },
    { kind: 'ai-thinking', label: 'IA', aiLabel: 'Consultando este paso…' },
  ],
  chat: [
    { kind: 'chat', label: 'Chat' },
    { kind: 'ai-thinking', label: 'Pensando IA', aiLabel: 'Preparando respuesta…' },
  ],
  university: [{ kind: 'university', label: 'Universidad' }],
  settings: [{ kind: 'settings', label: 'Ajustes' }],
};

export function DevSkeletonShowcase({ view }: { view: ViewId }) {
  const presets = VIEW_PRESETS[view] ?? VIEW_PRESETS.today;
  const [selected, setSelected] = useState<SkeletonKind>(presets[0]!.kind);

  useEffect(() => {
    setSelected(presets[0]!.kind);
  }, [view, presets]);

  const active = presets.find((p) => p.kind === selected) ?? presets[0]!;

  useWorkspaceHeader({
    breadcrumbs: [
      { id: 'skeleton-view', label: active.label },
    ],
    actions: (
      <div aria-hidden="true" className="skeleton skeleton-immediate flex items-center gap-2">
        <SkeletonBar shape="h-8 w-24 rounded-full" />
      </div>
    ),
  });

  return (
    <div className="w-full space-y-5">
      <div
        data-skeleton-switcher=""
        className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] pb-3"
      >
        <span className="text-xs font-medium text-[var(--ink-soft)]">Modo Skeletons (dev):</span>
        {presets.map((preset) => {
          const isCurrent = preset.kind === active.kind;
          return (
            <button
              key={preset.kind}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setSelected(preset.kind)}
              className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-medium ${
                isCurrent
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <Skeleton kind={active.kind} immediate label={active.aiLabel} />
    </div>
  );
}
