export const toolBtn = (active: boolean) =>
  `flex size-10 sm:size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
    active
      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
      : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]'
  }`;
