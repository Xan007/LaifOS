export function SkeletonBar({
  shape,
  soft = false,
}: {
  shape: string;
  soft?: boolean;
}) {
  return (
    <span
      className={`skeleton-bar ${soft ? 'skeleton-bar--soft' : ''} block ${
        shape.includes('rounded-') ? '' : 'rounded-full'
      } ${shape}`.trim()}
    />
  );
}

export function SkeletonHeading({ tabs = false }: { tabs?: boolean }) {
  return (
    <div className="flex h-11 items-center justify-between gap-3">
      <SkeletonBar shape={tabs ? 'h-5 w-40' : 'h-5 w-36'} />
      <SkeletonBar shape="h-9 w-28 md:hidden" />
    </div>
  );
}

export function TodaySkeletonGeometry() {
  return (
    <div className="workspace-page mx-auto w-full max-w-3xl space-y-7">
      <SkeletonHeading />
      <div className="max-w-[36ch] space-y-2.5">
        <SkeletonBar shape="h-6 w-11/12" />
        <SkeletonBar shape="h-6 w-3/5" />
      </div>
      <div className="space-y-4 border-t border-[var(--line)] pt-6">
        <SkeletonBar shape="h-4 w-24" />
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-9">
          <div className="space-y-2">
            <SkeletonBar shape="h-3 w-20" />
            <SkeletonBar shape="h-3.5 w-5/6" />
          </div>
          <div className="space-y-2">
            <SkeletonBar shape="h-3 w-24" />
            <SkeletonBar shape="h-3.5 w-4/5" />
          </div>
        </div>
      </div>
      <div className="space-y-3.5 border-t border-[var(--line)] pt-6">
        <div className="flex items-center justify-between">
          <SkeletonBar shape="h-4 w-20" />
          <SkeletonBar shape="h-3 w-16" />
        </div>
        <div className="flex flex-wrap gap-2.5">
          <SkeletonBar shape="h-10 w-44 rounded-full" />
          <SkeletonBar shape="h-10 w-48 rounded-full" />
          <SkeletonBar shape="h-10 w-52 rounded-full" />
        </div>
      </div>
      <div className="border-t border-[var(--line)] pt-5">
        <SkeletonBar shape="h-3.5 w-72 max-w-full" />
      </div>
    </div>
  );
}

export function ThoughtsSkeletonGeometry() {
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-8">
      <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[color-mix(in_oklch,var(--bg-elevated)_48%,transparent)] p-6">
        <SkeletonBar shape="h-3 w-36" />
        <SkeletonBar shape="h-6 w-4/5" />
        <SkeletonBar shape="h-3.5 w-2/3" />
        <div className="flex flex-wrap gap-2.5 pt-2">
          <SkeletonBar shape="h-9 w-36 rounded-full" />
          <SkeletonBar shape="h-9 w-24 rounded-full" />
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SkeletonBar shape="h-4 w-24" />
            <SkeletonBar shape="h-7 w-16 rounded-full" />
            <SkeletonBar shape="h-7 w-20 rounded-full" />
          </div>
          <SkeletonBar shape="size-8 rounded-lg" />
        </div>
        {['w-3/5', 'w-1/2', 'w-2/3'].map((w) => (
          <div key={w} className="space-y-2 border-t border-[var(--line)] py-4">
            <SkeletonBar shape={`h-4 ${w}`} />
            <SkeletonBar shape="h-3 w-5/6" />
            <div className="flex items-center gap-2 pt-0.5">
              <SkeletonBar shape="h-2.5 w-14" />
              <SkeletonBar shape="h-5 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MapSkeletonGeometry() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <SkeletonBar shape="h-5 w-36" />
        <SkeletonBar shape="h-8 w-28" />
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 21 }, (_, i) => (
          <SkeletonBar key={i} shape="aspect-square rounded-xl" soft />
        ))}
      </div>
      <div className="space-y-3 border-t border-[var(--line)] pt-4">
        <SkeletonBar shape="h-4 w-40" />
        <SkeletonBar shape="h-3 w-3/4" />
        <SkeletonBar shape="h-3 w-1/2" />
      </div>
    </div>
  );
}

export function TrainingSkeletonGeometry() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex items-center gap-2 overflow-hidden">
        <SkeletonBar shape="h-8 w-28 shrink-0" />
        <SkeletonBar shape="h-8 w-20 shrink-0" />
        <SkeletonBar shape="h-8 w-24 shrink-0" />
        <SkeletonBar shape="h-8 w-32 shrink-0" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <SkeletonBar shape="h-6 w-28" />
              <SkeletonBar shape="h-3 w-20" />
            </div>
            <SkeletonBar shape="size-8 rounded-lg" />
          </div>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {['w-2/5', 'w-1/2', 'w-1/3'].map((w) => (
              <div key={w} className="flex items-center justify-between py-3.5">
                <SkeletonBar shape={`h-3.5 ${w}`} />
                <SkeletonBar shape="h-3 w-12" />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-2">
            <SkeletonBar shape="h-10 w-32" />
            <SkeletonBar shape="h-4 w-28" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="mx-auto grid max-w-sm grid-cols-2 gap-6 pt-2">
            <SkeletonBar shape="mx-auto h-60 w-28 rounded-[32px]" soft />
            <SkeletonBar shape="mx-auto h-60 w-28 rounded-[32px]" soft />
          </div>
          <div className="mx-auto flex max-w-xs justify-center gap-4">
            <SkeletonBar shape="h-3 w-12" />
            <SkeletonBar shape="h-3 w-20" />
            <SkeletonBar shape="h-3 w-16" />
          </div>
        </div>
      </div>
      <div className="space-y-3 border-t border-[var(--line)] pt-5">
        <div className="flex items-center justify-between">
          <SkeletonBar shape="h-3.5 w-36" />
          <SkeletonBar shape="h-3 w-28" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-between">
                <SkeletonBar shape="h-3 w-14" />
                <SkeletonBar shape="h-3 w-4" />
              </div>
              <SkeletonBar shape="h-1.5 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ShoppingSkeletonGeometry() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <SkeletonBar shape="h-3 w-36" />
          <SkeletonBar shape="h-7 w-40" />
        </div>
        <SkeletonBar shape="h-9 w-28" />
      </div>
      <SkeletonBar shape="h-1.5 w-full" />
      <SkeletonBar shape="h-11 w-full rounded-xl" soft />
      <div className="divide-y divide-[var(--line)]">
        {['w-3/5', 'w-1/2', 'w-2/5', 'w-1/2'].map((w, i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 py-3">
            <SkeletonBar shape="size-5 shrink-0 rounded-md" />
            <SkeletonBar shape="size-9 shrink-0 rounded-lg" soft />
            <div className="flex-1 space-y-2">
              <SkeletonBar shape={`h-3.5 ${w}`} />
              <SkeletonBar shape="h-2.5 w-1/3" />
            </div>
            <SkeletonBar shape="h-4 w-16 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OffSearchSkeletonGeometry() {
  const rows = [
    ['w-3/5', 'w-2/5'],
    ['w-1/2', 'w-1/3'],
    ['w-2/3', 'w-1/4'],
    ['w-1/2', 'w-2/5'],
  ] as const;
  return (
    <div className="space-y-1 py-1">
      {rows.map(([titleW, metaW], i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl px-2 py-2">
          <SkeletonBar shape="size-10 shrink-0 rounded-lg" soft />
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonBar shape={`h-3 ${titleW}`} />
            <SkeletonBar shape={`h-2.5 ${metaW}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OffersSkeletonGeometry() {
  return (
    <div className="divide-y divide-[var(--line)]">
      {['w-4/5', 'w-2/3', 'w-3/4'].map((w, i) => (
        <div key={i} className="space-y-2 py-3.5">
          <SkeletonBar shape="h-2.5 w-24" />
          <SkeletonBar shape={`h-3.5 ${w}`} />
          <SkeletonBar shape="h-2.5 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function AiThinkingSkeletonGeometry({ label }: { label?: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 py-2">
      {label && <p className="text-xs font-medium text-[var(--ink-soft)]">{label}</p>}
      <div className="space-y-2.5">
        <SkeletonBar shape="h-3 w-[92%]" />
        <SkeletonBar shape="h-3 w-[78%]" />
        <SkeletonBar shape="h-3 w-[52%]" />
      </div>
    </div>
  );
}
