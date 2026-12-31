import './skeleton.css';
import { loadingMotion } from '../../lib/motion';
import { useDelayedLoading } from './hooks/useDelayedLoading';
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
  | 'pending'
  | 'plans'
  | 'shopping'
  | 'off-search'
  | 'offers'
  | 'ai-thinking'
  | 'chat'
  | 'university'
  | 'settings'
  | 'studio'
  | 'media'
  | 'sealed';

function Rows({ actions = false }: { actions?: boolean }) {
  return (
    <div>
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
          <SkeletonBar shape="h-7 w-2/5" />
          <div className="flex flex-wrap items-center gap-2">
            <SkeletonBar shape="h-3 w-16" />
            <SkeletonBar shape="h-7 w-24 rounded-full" />
            <SkeletonBar shape="h-7 w-24 rounded-full" />
          </div>
          <div className="flex items-center justify-between py-3">
            <SkeletonBar shape="h-7 w-36 rounded-lg" />
            <div className="flex items-center gap-2">
              <SkeletonBar shape="h-4 w-6" />
              <SkeletonBar shape="h-4 w-6" />
            </div>
          </div>
          <div className="space-y-3 pt-1">
            <SkeletonBar shape="h-5 w-44" />
            <SkeletonBar shape="h-3.5 w-full" />
            <SkeletonBar shape="h-3.5 w-[92%]" />
            <SkeletonBar shape="h-3.5 w-[78%]" />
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
        <div className="mx-auto w-full max-w-4xl space-y-4">
          <SkeletonBar shape="h-9 w-48 rounded-xl" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3'].map(width => (
              <div key={width} className="min-h-32 space-y-3 p-4">
                <SkeletonBar shape={'h-5 ' + width} />
                <SkeletonBar shape="h-3 w-4/5" soft />
                <div className="flex gap-2 pt-2">
                  {[0, 1, 2, 3].map(i => <SkeletonBar key={i} shape="size-4 rounded-md" />)}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case 'pending':
      return (
        <div className="mx-auto w-full max-w-3xl">
          <div className="mb-5 flex h-11 items-center gap-2">
            <SkeletonBar shape="h-9 w-24"/><SkeletonBar shape="h-9 w-20"/><SkeletonBar shape="h-9 w-16"/>
          </div>
          {['w-3/5','w-2/5','w-1/2','w-2/3'].map(w =>
            <div key={w} className={'flex min-h-[50px] items-center gap-3'}>
              <SkeletonBar shape={'size-5 rounded-md'}/>
              <SkeletonBar shape={'h-3.5 '+w}/>
            </div>)}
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
    case 'university':
      return (
        <div className="mx-auto w-full max-w-4xl space-y-6">
          <div className="space-y-2.5 pb-5">
            <SkeletonBar shape="h-5 w-20 rounded-full" />
            <SkeletonBar shape="h-7 w-2/5" />
            <SkeletonBar shape="h-3.5 w-1/2" />
            <SkeletonBar shape="h-1.5 w-full max-w-md rounded-full" soft />
          </div>
          <div className="flex flex-wrap gap-2">
            <SkeletonBar shape="h-9 w-20 rounded-full" />
            <SkeletonBar shape="h-9 w-28 rounded-full" />
            <SkeletonBar shape="h-9 w-24 rounded-full" />
          </div>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="space-y-2">
                <SkeletonBar shape="h-6 rounded-lg" soft />
                <SkeletonBar shape="h-24 rounded-xl" />
                <SkeletonBar shape="h-20 rounded-xl" soft />
              </div>
            ))}
          </div>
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
            <Rows actions />
            <div className="pt-4">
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
            <svg viewBox="0 0 320 260" className="skeleton-figure h-64 w-full sm:h-80" fill="currentColor">
              <path d="M148 232Q164 209 153 149L99 99Q144 125 159 145L174 72L168 154Q193 124 222 119Q163 163 166 185L172 232Z"/>
              <path opacity=".68" d="M94 155C34 147 39 79 93 79C84 44 124 27 146 40C172 1 231 39 219 73C276 57 290 139 234 146Q203 174 167 158Q116 175 94 155Z"/>
              <path d="M102 235Q154 222 218 235Q148 241 102 235"/>
            </svg>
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
          <div className="mt-7 space-y-4 pt-5">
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
  delayMs = loadingMotion.delayMs,
  label,
}: {
  kind: SkeletonKind;
  immediate?: boolean;
  delayMs?: number;
  label?: string;
}) {
  const wait = immediate ? 0 : Math.max(0, delayMs);
  const visible = useDelayedLoading(wait > 0, { showDelayMs: wait, minDisplayMs: 0 });
  return (
    <div
      data-delay={wait}
      style={{ visibility: wait && !visible ? 'hidden' : 'visible' }}
      role="status"
      aria-live="polite"
      className={`skeleton w-full ${immediate ? 'skeleton-immediate' : visible || !wait ? 'skeleton-ready' : ''}`}
      data-skeleton={kind}
    >
      <span className="sr-only">{label ?? 'Cargando contenido'}</span>
      <div aria-hidden="true">
        <Geometry kind={kind} label={label} />
      </div>
    </div>
  );
}
