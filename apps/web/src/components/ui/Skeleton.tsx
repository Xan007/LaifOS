import './skeleton.css';
import {
  AiThinkingSkeletonGeometry,
  MapSkeletonGeometry,
  OffersSkeletonGeometry,
  OffSearchSkeletonGeometry,
  ShoppingSkeletonGeometry,
  SkeletonBar,
  SkeletonHeading,
  ThoughtsSkeletonGeometry,
  TodaySkeletonGeometry,
  TrainingSkeletonGeometry,
} from './SkeletonViews';

export type SkeletonKind =
  | 'access'
  | 'today'
  | 'journal'
  | 'thoughts'
  | 'map'
  | 'habits'
  | 'training'
  | 'plans'
  | 'shopping'
  | 'off-search'
  | 'offers'
  | 'ai-thinking'
  | 'chat'
  | 'settings'
  | 'studio'
  | 'media'
  | 'sealed';

function Rows({ actions = false }: { actions?: boolean }) {
  return (
    <div className="divide-y divide-[var(--line)]">
      {['w-3/5', 'w-2/5', 'w-1/2'].map((width) => (
        <div key={width} className="flex min-h-16 items-center gap-4 py-3.5">
          <div className="flex-1 space-y-2.5">
            <SkeletonBar shape={`h-3.5 ${width}`} />
            <SkeletonBar shape="h-2.5 w-1/3" />
          </div>
          {actions && <SkeletonBar shape="h-6 w-11 rounded-full" />}
        </div>
      ))}
    </div>
  );
}

function Geometry({ kind, label }: { kind: SkeletonKind; label?: string }) {
  switch (kind) {
    case 'access':
    case 'sealed':
      return (
        <div className={`mx-auto flex min-h-[82svh] flex-col justify-center gap-5 ${kind === 'access' ? 'max-w-md' : 'max-w-2xl'}`}>
          <SkeletonBar shape="h-3 w-20" />
          <SkeletonBar shape="h-7 w-3/5" />
          <SkeletonBar shape="h-3.5 w-5/6" />
          <SkeletonBar shape="h-11 rounded-xl" soft />
          <SkeletonBar shape="h-10 w-44 rounded-full" />
        </div>
      );
    case 'today':
      return <TodaySkeletonGeometry />;
    case 'journal':
      return (
        <div className="mx-auto w-full max-w-2xl space-y-5">
          <div className="relative pb-6">
            <SkeletonBar shape="h-40 w-full rounded-2xl" soft />
            <div className="absolute bottom-0 left-4 rounded-2xl bg-[var(--bg-canvas)] p-1">
              <SkeletonBar shape="size-14 rounded-xl" />
            </div>
          </div>
          <SkeletonBar shape="h-7 w-2/5" />
          <div className="flex flex-wrap items-center gap-2">
            <SkeletonBar shape="h-3 w-16" />
            <SkeletonBar shape="h-7 w-24 rounded-full" />
            <SkeletonBar shape="h-7 w-24 rounded-full" />
          </div>
          <div className="flex items-center justify-between border-y border-[var(--line)] py-3">
            <SkeletonBar shape="h-7 w-36 rounded-lg" />
            <div className="flex items-center gap-2">
              <SkeletonBar shape="h-4 w-6" />
              <SkeletonBar shape="h-4 w-6" />
            </div>
          </div>
          <div className="space-y-3 pt-1">
            <SkeletonBar shape="h-5 w-44" />
            <SkeletonBar shape="h-3.5 w-full" />
            <SkeletonBar shape="h-3.5 w-11/12" />
            <SkeletonBar shape="h-3.5 w-3/4" />
          </div>
          <div className="space-y-3 pt-2">
            <SkeletonBar shape="h-5 w-36" />
            <SkeletonBar shape="h-3.5 w-5/6" />
            <SkeletonBar shape="h-3.5 w-2/3" />
          </div>
        </div>
      );
    case 'thoughts':
      return <ThoughtsSkeletonGeometry />;
    case 'map':
      return <MapSkeletonGeometry />;
    case 'training':
      return <TrainingSkeletonGeometry />;
    case 'shopping':
      return <ShoppingSkeletonGeometry />;
    case 'off-search':
      return <OffSearchSkeletonGeometry />;
    case 'offers':
      return <OffersSkeletonGeometry />;
    case 'ai-thinking':
      return <AiThinkingSkeletonGeometry label={label} />;
    case 'plans':
      return (
        <div className="mx-auto w-full max-w-2xl">
          <div className="space-y-5 rounded-[22px] border border-[var(--line)] bg-[color-mix(in_oklch,var(--bg-elevated)_48%,transparent)] p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <SkeletonBar shape="h-6 w-48" />
                <SkeletonBar shape="h-3 w-28" />
              </div>
              <SkeletonBar shape="size-8 rounded-lg" />
            </div>
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {['w-3/5', 'w-1/2', 'w-2/3', 'w-2/5'].map((w, i) => (
                <div key={i} className="flex items-center gap-3.5 py-3.5">
                  <SkeletonBar shape="size-9 shrink-0 rounded-xl" soft />
                  <div className="flex-1 space-y-2">
                    <SkeletonBar shape={`h-3.5 ${w}`} />
                    {i === 0 && <SkeletonBar shape="h-2.5 w-2/5" />}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--line)] pt-4">
              <SkeletonBar shape="h-3 w-24" />
              <SkeletonBar shape="h-8 w-24 rounded-full" />
            </div>
          </div>
        </div>
      );
    case 'studio':
      return (
        <div className="mx-auto max-w-lg space-y-4">
          <SkeletonHeading />
          <SkeletonBar shape="mx-auto h-9 w-3/4" />
          <SkeletonBar shape="mx-auto aspect-square max-w-[360px] rounded-2xl" soft />
        </div>
      );
    case 'media':
      return (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonBar key={i} shape="aspect-square rounded-xl" soft />
          ))}
        </div>
      );
    case 'chat':
      return (
        <div className="mx-auto flex h-[calc(100dvh-196px)] min-h-64 w-full max-w-2xl flex-col gap-6 md:h-[calc(100dvh-144px)]">
          <SkeletonHeading />
          <SkeletonBar shape="h-3.5 w-2/3" />
          <SkeletonBar shape="ml-auto h-9 w-2/5 rounded-2xl" />
          <SkeletonBar shape="mt-auto h-24 rounded-2xl" soft />
        </div>
      );
    case 'settings':
      return (
        <div className="grid gap-8 md:grid-cols-[224px_minmax(0,1fr)] md:gap-12">
          <div className="hidden space-y-2 md:block">
            <SkeletonBar shape="h-10 w-full rounded-xl" />
            <SkeletonBar shape="h-10 w-5/6 rounded-xl" soft />
            <SkeletonBar shape="h-10 w-4/5 rounded-xl" soft />
            <SkeletonBar shape="h-10 w-5/6 rounded-xl" soft />
          </div>
          <div className="max-w-md space-y-5">
            <SkeletonBar shape="h-10 w-full rounded-xl md:hidden" soft />
            <div className="space-y-2">
              <SkeletonBar shape="h-5 w-28" />
              <SkeletonBar shape="h-3 w-64 max-w-full" />
            </div>
            <SkeletonBar shape="h-10 w-full rounded-xl" />
            <SkeletonBar shape="h-36 w-full rounded-2xl" soft />
            <div className="border-t border-[var(--line)] pt-4">
              <SkeletonBar shape="h-9 w-full rounded-xl" />
            </div>
          </div>
        </div>
      );
    case 'habits':
      return (
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-3 flex min-h-11 items-center justify-between gap-4 md:hidden">
            <SkeletonBar shape="h-6 w-36" />
            <div className="flex gap-2">
              <SkeletonBar shape="size-9 rounded-lg" />
              <SkeletonBar shape="size-9 rounded-lg" />
            </div>
          </div>
          <div className="flex flex-col items-center py-3">
            <div className="relative grid size-52 place-items-center rounded-full border border-[var(--line)] bg-[color-mix(in_oklch,var(--bg-elevated)_32%,transparent)] sm:size-60">
              <div className="flex flex-col items-center">
                <div className="relative h-24 w-32">
                  <SkeletonBar shape="absolute bottom-2 left-1/2 h-16 w-20 -translate-x-1/2 rounded-full" soft />
                  <SkeletonBar shape="absolute top-1 left-6 size-12 rounded-full" soft />
                  <SkeletonBar shape="absolute top-2 right-6 size-11 rounded-full" soft />
                </div>
                <SkeletonBar shape="-mt-2 h-12 w-2 rounded-full" />
              </div>
            </div>
            <div className="mt-5 flex justify-center gap-5">
              <SkeletonBar shape="h-3 w-16" />
              <SkeletonBar shape="h-3 w-16" />
              <SkeletonBar shape="h-3 w-14" />
            </div>
          </div>
          <div className="mt-4 flex justify-center gap-2.5">
            <SkeletonBar shape="h-10 w-36" />
            <SkeletonBar shape="h-10 w-32" />
          </div>
          <SkeletonBar shape="mx-auto mt-3 h-3 w-52" />
          <SkeletonBar shape="mx-auto mt-2.5 h-3 w-28" />
          <div className="mt-7 space-y-4 border-t border-[var(--line)] pt-5">
            <div className="flex items-center justify-between">
              <SkeletonBar shape="h-4 w-20" />
              <SkeletonBar shape="h-3 w-40" />
            </div>
            <SkeletonBar shape="h-11 w-full rounded-xl" soft />
            <Rows />
          </div>
        </div>
      );
  }
}

export function Skeleton({
  kind,
  immediate = false,
  label,
}: {
  kind: SkeletonKind;
  immediate?: boolean;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`skeleton w-full ${immediate ? 'skeleton-immediate' : ''}`}
      data-skeleton={kind}
    >
      <span className="sr-only">{label ?? 'Cargando contenido'}</span>
      <div aria-hidden="true">
        <Geometry kind={kind} label={label} />
      </div>
    </div>
  );
}
