import { useEffect, useState } from 'react';
import type { useVaultJournal } from '../../vault/hooks/useVaultJournal';
import type { ViewId } from '../navigation';

export function useTodayEntry(
  view: ViewId,
  journal: ReturnType<typeof useVaultJournal>,
  select: (id: string) => void,
) {
  const [requested, request] = useState(false);
  const { loading, loadFailed, openOrCreateTodayEntry } = journal;

  useEffect(() => {
    if (!requested) return;
    if (view !== 'journal' || loadFailed) {
      request(false);
    } else if (!loading) {
      select(openOrCreateTodayEntry().id);
      request(false);
    }
  }, [requested, view, loading, loadFailed, openOrCreateTodayEntry, select]);

  function writeToday() {
    if (loading) request(true);
    else if (!loadFailed) select(openOrCreateTodayEntry().id);
  }

  // Mount the mobile editor only after its initial selection is known.
  return { writeToday, loading: loading || requested, loadFailed };
}
