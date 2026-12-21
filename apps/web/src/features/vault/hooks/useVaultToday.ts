import { useMemo } from 'react';
import type { Boundary, Phrase } from '@laifos/core';
import { useToday } from '../../schedule/useToday';

function deterministicIndex(dateKey: string, salt: string, length: number): number {
  if (length <= 0) return 0;
  const input = `${dateKey}|${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % length;
}

export function useVaultToday(phrases: readonly Phrase[], boundaries: readonly Boundary[]) {
  const today = useToday();

  return useMemo(() => {
    const activePhrases = phrases.filter((p) => p.active);
    const activeSelf = boundaries.filter((b) => b.active && b.category === 'self');
    const activeOthers = boundaries.filter((b) => b.active && b.category === 'others');

    const phrase =
      activePhrases.length > 0
        ? activePhrases[deterministicIndex(today, 'phrase', activePhrases.length)]?.text ?? null
        : null;

    const selfLimit =
      activeSelf.length > 0
        ? activeSelf[deterministicIndex(today, 'self', activeSelf.length)]?.text ?? null
        : null;

    const othersLimit =
      activeOthers.length > 0
        ? activeOthers[deterministicIndex(today, 'others', activeOthers.length)]?.text ?? null
        : null;

    return {
      today,
      phrase,
      selfLimit,
      othersLimit,
      hasPhrases: activePhrases.length > 0,
      hasSelfLimit: activeSelf.length > 0,
      hasOthersLimit: activeOthers.length > 0,
    };
  }, [boundaries, phrases, today]);
}
