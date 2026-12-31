import { useLayoutEffect } from 'react';
import { useBackHandler, useNavigationHistory } from '../../../lib/navigation-history';
import type { ViewId } from '../navigation';

type Journal = 'entries' | 'map' | 'thoughts';
type Plans = 'plans' | 'pending' | 'shopping';
type Habits = 'trees' | 'training';

interface WorkspaceRoute {
  view: ViewId;
  setView: (next: ViewId, restore?: boolean) => void;
  journalSubView: Journal;
  setJournalSubView: (next: Journal) => void;
  plansSubView: Plans;
  setPlansSubView: (next: Plans) => void;
  habitsSubView: Habits;
  setHabitsSubView: (next: Habits) => void;
  simpleView: boolean;
  setSimpleView: (value: boolean) => void;
}

// Record the committed destination once, before overlays register their effects.
export function useWorkspaceHistory({
  view, setView, journalSubView, setJournalSubView, plansSubView, setPlansSubView,
  habitsSubView, setHabitsSubView, simpleView, setSimpleView,
}: WorkspaceRoute) {
  const history = useNavigationHistory();
  const route = view === 'journal' && journalSubView !== 'entries' ? 'journal:' + journalSubView
    : view === 'plans' && plansSubView !== 'plans' ? 'plans:' + plansSubView
    : view === 'habits' && habitsSubView === 'training' ? 'habits:training' : view;

  useLayoutEffect(() => {
    history?.pushView(route);
  }, [history, route]);

  useLayoutEffect(() => {
    if (!history) return;
    history.setViewListener((id) => {
      const [section, tab] = (id ?? 'today').split(':');
      setSimpleView(false);
      switch (section) {
        case 'journal':
          setJournalSubView(tab === 'map' || tab === 'thoughts' ? tab : 'entries');
          break;
        case 'plans':
          setPlansSubView(tab === 'pending' || tab === 'shopping' ? tab : 'plans');
          break;
        case 'habits':
          setHabitsSubView(tab === 'training' ? 'training' : 'trees');
          break;
        case 'today': case 'settings': case 'chat': case 'university':
          break;
        default:
          return;
      }
      setView(section, true);
    });
    return () => history.setViewListener(null);
  }, [history, setView, setSimpleView, setJournalSubView, setPlansSubView, setHabitsSubView]);

  useBackHandler(simpleView, () => setSimpleView(false), 'despejar-view');
}
