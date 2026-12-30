import { useEffect, useRef } from 'react';
import { emit } from '../../../lib/events';
import type { ViewId } from '../../shell/navigation';
import type { EncryptedRepo } from '@laifos/core';
const names = {
  today: 'hoy',
  university: 'hoy',
  journal: 'diario',
  plans: 'planes',
  habits: 'habitos',
  chat: 'chat',
  settings: 'ajustes',
} as const;
export function useEntityEvents(
  mounted: boolean,
  view: ViewId,
  simple: boolean,
  saveState: string,
  repo: EncryptedRepo | null,
  quietEntry = false,
) {
  const greeted = useRef(false);
  useEffect(() => {
    if (mounted && !greeted.current) {
      greeted.current = true;
      if (!quietEntry) emit('app:unlocked');
    }
  }, [mounted, quietEntry]);
  useEffect(() => {
    emit('app:view_changed', names[view]);
  }, [view, mounted]);
  useEffect(() => {
    emit('ui:despejar', { active: simple });
  }, [simple, mounted]);
  useEffect(() => {
    if (!mounted) return;
    emit('journal:typing', { active: saveState === 'saving' });
  }, [mounted, saveState]);
  useEffect(() => {
    if (saveState === 'saved') emit('journal:saved');
  }, [saveState]);
  useEffect(() => {
    if (!mounted || !repo) return;
    return repo.onHabitMark((mark) => emit(mark === 'positive' ? 'habit:positive' : 'habit:negative'));
  }, [mounted, repo]);
  useEffect(() => {
    if (!mounted || !repo) return;
    return repo.onPlanProgress((complete) => emit(complete ? 'plan:completed' : 'plan:step_done'));
  }, [mounted, repo]);
  useEffect(() => {
    if (!mounted || view !== 'plans') return;
    let focused = false;
    const update = () => {
      const next = !!document.querySelector('.pl-focus');
      if (next !== focused) emit(next ? 'focus:started' : 'focus:ended');
      focused = next;
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true });
    update();
    return () => {
      observer.disconnect();
      if (focused) emit('focus:ended');
    };
  }, [view, mounted]);
}
