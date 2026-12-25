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
        <div key={width} className="flex min-h-20 items-center gap-4 py-4">
          <div className="flex-1 space-y-3">
            <SkeletonBar shape={`h-3 ${width}`} />
            <SkeletonBar shape="h-2 w-1/3" />
          </div>
          {actions && <SkeletonBar shape="size-10" />}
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
        <div className={`mx-auto flex min-h-[90svh] flex-col justify-center gap-6 ${kind === 'access' ? 'max-w-md' : 'max-w-2xl'}`}>
          <SkeletonBar shape="h-3 w-20" />
          <SkeletonBar shape="h-7 w-3/5" />
          <SkeletonBar shape="h-3 w-5/6" />
          <SkeletonBar shape="h-11 rounded-xl" />
          <SkeletonBar shape="h-11" />
        </div>
      );
    case 'today':
      return <TodaySkeletonGeometry />;
    case 'journal':
      return (
        <div className="workspace-split">
          <div className="space-y-3">
            <SkeletonHeading tabs />
            <SkeletonBar shape="h-10 rounded-xl" />
            <div className="flex h-11 items-center justify-between">
              <SkeletonBar shape="h-3 w-28" />
              <SkeletonBar shape="h-8 w-20" />
            </div>
            <Rows />
          </div>
          <div className="hidden space-y-5 pt-6 lg:block">
            <SkeletonBar shape="h-7 w-2/5" />
            <SkeletonBar shape="h-3 w-28" />
            <SkeletonBar shape="h-3 w-5/6" />
            <SkeletonBar shape="h-3 w-3/5" />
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
        <>
          <SkeletonHeading tabs />
          <div className="workspace-split mt-4">
            <div className="grid grid-cols-1 gap-4 p-1.5 lg:gap-5">
              <SkeletonBar shape="h-24 rounded-2xl lg:h-28" />
              <SkeletonBar shape="h-24 rounded-2xl lg:h-28" />
            </div>
            <div className="hidden space-y-3 lg:block">
              <SkeletonBar shape="h-11 w-36" />
              <SkeletonBar shape="h-60 w-full rounded-2xl" />
            </div>
          </div>
        </>
      );
    case 'studio':
      return (
        <div className="mx-auto max-w-lg space-y-4">
          <SkeletonHeading />
          <SkeletonBar shape="mx-auto h-10 w-3/4" />
          <SkeletonBar shape="mx-auto aspect-square max-w-[360px] rounded-2xl" />
        </div>
      );
    case 'media':
      return (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonBar key={i} shape="aspect-square rounded-xl" />
          ))}
        </div>
      );
    case 'chat':
      return (
        <div className="flex h-[calc(100dvh-196px)] min-h-64 flex-col gap-6 md:h-[calc(100dvh-144px)]">
          <SkeletonHeading />
          <SkeletonBar shape="h-3 w-2/3" />
          <SkeletonBar shape="ml-auto h-9 w-2/5" />
          <SkeletonBar shape="mt-auto h-28 rounded-3xl" />
        </div>
      );
    case 'settings':
      return (
        <div className="space-y-4">
          <SkeletonBar shape="h-6 w-24" />
          <SkeletonBar shape="h-3 w-48" />
          <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
            <SkeletonBar shape="h-10 w-20" />
            <SkeletonBar shape="h-10 w-28" />
            <SkeletonBar shape="h-10 w-28" />
            <SkeletonBar shape="h-10 w-44" />
          </div>
          <Rows actions />
        </div>
      );
    case 'habits':
      return (
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-3 flex min-h-11 items-center justify-between gap-4 md:hidden">
            <SkeletonBar shape="h-6 w-36" />
            <div className="flex gap-2">
              <SkeletonBar shape="size-10" />
              <SkeletonBar shape="size-10" />
            </div>
          </div>
          <div className="py-2">
            <SkeletonBar shape="mx-auto h-52 w-52 rounded-full sm:h-60 sm:w-60" />
            <div className="mt-4 flex justify-center gap-5">
              <SkeletonBar shape="h-3.5 w-20" />
              <SkeletonBar shape="h-3.5 w-20" />
              <SkeletonBar shape="h-3.5 w-16" />
            </div>
          </div>
          <div className="mt-5 flex justify-center gap-2.5">
            <SkeletonBar shape="h-11 w-36" />
            <SkeletonBar shape="h-11 w-32" />
          </div>
          <SkeletonBar shape="mx-auto mt-3 h-3 w-28" />
          <div className="mt-8 space-y-4 border-t border-[var(--line)] pt-5">
            <div className="flex items-center justify-between">
              <SkeletonBar shape="h-4 w-20" />
              <SkeletonBar shape="h-3 w-44" />
            </div>
            <SkeletonBar shape="h-12 w-full rounded-2xl" />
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
