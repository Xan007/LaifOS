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
      <div className="space-y-4 pt-6">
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
      <div className="space-y-3.5 pt-6">
        <div className="flex items-center justify-between">
          <SkeletonBar shape="h-4 w-20" />
          <SkeletonBar shape="h-3 w-16" />
        </div>
        {['w-1/2','w-2/3','w-2/5'].map(w =>
          <div className="flex min-h-11 items-center gap-3" key={w}>
            <SkeletonBar shape="size-6 rounded-lg" soft/>
            <SkeletonBar shape={'h-3.5 '+w}/>
            <SkeletonBar shape="ml-auto size-8"/>
          </div>)}
      </div>
      <div className="pt-5">
        <SkeletonBar shape="h-3.5 w-72 max-w-full" />
      </div>
    </div>
  );
}

export function ThoughtsSkeletonGeometry() {
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-8">
      <div className="space-y-4 rounded-2xl p-6">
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
          <div key={w} className="space-y-2 py-4">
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
        {Array.from({ length: 7 }, (_, i) => (
          <SkeletonBar key={i} shape="h-14 rounded-full" soft />
        ))}
      </div>
      <div className="space-y-3 pt-4">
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
          <div>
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
            {[0,1].map(i => <svg key={i} className="skeleton-figure mx-auto h-60 w-full" viewBox="0 0 108 250" fill="currentColor">
              <ellipse cx="54" cy="19" rx="14" ry="18"/>
              <path d="M46 34Q45 40 27 43Q18 45 16 66L4 129Q7 136 13 128L31 73Q39 91 31 114L36 175L37 229L30 240Q27 245 46 243L54 136L62 243Q81 245 78 240L71 229L72 175L77 114Q69 91 77 73L95 128Q101 136 104 129L92 66Q90 45 81 43Q63 40 62 34Z"/>
            </svg>)}
          </div>
          <div className="mx-auto flex max-w-xs justify-center gap-4">
            <SkeletonBar shape="h-3 w-12" />
            <SkeletonBar shape="h-3 w-20" />
            <SkeletonBar shape="h-3 w-16" />
          </div>
        </div>
      </div>
      <div className="space-y-3 pt-5">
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
      <div>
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
    <div>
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
