import './skeleton.css';

export type SkeletonKind = 'access' | 'today' | 'journal' | 'habits' | 'plans' | 'chat' | 'settings' | 'studio' | 'media' | 'sealed';

function Bar({ shape }: { shape: string }) {
  return <span className={`skeleton-bar block ${shape.includes('rounded-') ? '' : 'rounded-full'} ${shape}`} />;
}

function Heading({ tabs = false }: { tabs?: boolean }) {
  return (
    <div className="flex h-11 items-center justify-between">
      <Bar shape={tabs ? 'h-5 w-40' : 'h-5 w-24'} />
      <Bar shape="h-10 w-28" />
    </div>
  );
}

function Rows({ actions = false }: { actions?: boolean }) {
  return (
    <div className="divide-y divide-[var(--line)]">
      {['w-3/5', 'w-2/5', 'w-1/2'].map(width => (
        <div key={width} className="flex min-h-20 items-center gap-4 py-4">
          <div className="flex-1 space-y-3">
            <Bar shape={`h-3 ${width}`} />
            <Bar shape="h-2 w-1/3" />
          </div>
          {actions && <Bar shape="size-10" />}
        </div>
      ))}
    </div>
  );
}

function Geometry({ kind }: { kind: SkeletonKind }) {
  switch (kind) {
    case 'access':
    case 'sealed':
      return (
        <div className={`mx-auto flex min-h-[90svh] flex-col justify-center gap-6 ${kind === 'access' ? 'max-w-md' : 'max-w-2xl'}`}>
          <Bar shape="h-3 w-20" />
          <Bar shape="h-7 w-3/5" />
          <Bar shape="h-3 w-5/6" />
          <Bar shape="h-11 rounded-xl" />
          <Bar shape="h-11" />
        </div>
      );
    case 'today':
      return (
        <div className="mx-auto w-full max-w-2xl space-y-6">
          <Heading />
          <Bar shape="h-6 w-4/5" />
          <Rows />
        </div>
      );
    case 'journal':
      return (
        <div className="workspace-split">
          <div className="space-y-3">
            <Heading />
            <Bar shape="h-10 rounded-xl" />
            <div className="flex h-11 items-center justify-between"><Bar shape="h-3 w-28" /><Bar shape="h-8 w-20" /></div>
            <Rows />
          </div>
          <div className="hidden space-y-5 pt-6 lg:block">
            <Bar shape="h-7 w-2/5" /><Bar shape="h-3 w-28" />
            <Bar shape="h-3 w-5/6" /><Bar shape="h-3 w-3/5" />
          </div>
        </div>
      );
    case 'plans':
      return (
        <>
          <Heading tabs />
          <div className="workspace-split mt-4">
            <div className="grid grid-cols-2 gap-4 p-1.5 lg:grid-cols-1 lg:gap-5">
              <Bar shape="h-28 rounded-2xl lg:h-32" /><Bar shape="h-28 rounded-2xl lg:h-32" />
            </div>
            <div className="space-y-3">
              <Bar shape="h-11 w-36" />
              <Bar shape="h-60 w-full rounded-2xl" />
            </div>
          </div>
        </>
      );
    case 'studio':
      return <div className="mx-auto max-w-lg space-y-4"><Heading /><Bar shape="mx-auto h-10 w-3/4" /><Bar shape="mx-auto aspect-square max-w-[360px] rounded-2xl" /></div>;
    case 'media':
      return <div className="grid grid-cols-3 gap-2">{Array.from({ length: 6 }, (_, i) => <Bar key={i} shape="aspect-square rounded-xl" />)}</div>;
    case 'chat':
      return (
        <div className="flex h-[calc(100dvh-196px)] min-h-64 flex-col gap-6 md:h-[calc(100dvh-144px)]">
          <Heading /><Bar shape="h-3 w-2/3" /><Bar shape="ml-auto h-9 w-2/5" />
          <Bar shape="mt-auto h-28 rounded-3xl" />
        </div>
      );
    case 'settings':
      return (
        <div className="space-y-4">
          <Bar shape="h-6 w-24" /><Bar shape="h-3 w-48" />
          <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
            <Bar shape="h-10 w-20" /><Bar shape="h-10 w-28" />
            <Bar shape="h-10 w-28" /><Bar shape="h-10 w-44" />
          </div>
          <Rows actions />
        </div>
      );
    case 'habits':
      return (
        <div className="workspace-split mx-auto max-w-5xl">
          <div>
            <Heading />
            <div className="mt-3 hidden lg:block"><Rows actions /></div>
            <Bar shape="mt-3 h-14 w-40 rounded-2xl lg:hidden" />
          </div>
          <div>
            <Heading />
            <Bar shape="mx-auto mt-3 h-52 w-48 rounded-full sm:h-64" />
            <Bar shape="mx-auto mt-6 h-11 w-60" />
            <Bar shape="mt-12 h-4 w-20" />
          </div>
        </div>
      );
  }
}

export function Skeleton({ kind }: { kind: SkeletonKind }) {
  return (
    <div role="status" className="skeleton w-full" data-skeleton={kind}>
      <span className="sr-only">Cargando contenido</span>
      <div aria-hidden="true"><Geometry kind={kind} /></div>
    </div>
  );
}
