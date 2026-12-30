import type { ReactNode } from 'react';
import { journalDate } from '@laifos/core';
import type { AppSidebarData } from '../../components/layout/AppSidebarTypes';
import type { VaultViewContentProps } from '../shell/VaultViewContent';
import { leaves } from '../habits/leaves';
import { fromVault } from '../plans/VaultPlansView';
import { Album } from './Album';

type Props = Pick<VaultViewContentProps, 'plansState' | 'journalState' | 'habitsState'> & {
  sidebar: AppSidebarData;
  openEntry: (id: string) => void;
  children: ReactNode;
};

export function VaultAlbum({ plansState, journalState, habitsState, sidebar, openEntry, children }: Props) {
  return (
    <Album
      data={() => ({
        plans: plansState.plans.map(fromVault),
        tasks: { list: plansState.todos, write: plansState.writeTodo },
        leaves: habitsState.habits.reduce((sum, h) => sum + leaves(h).length, 0),
        entries: journalState.entries
          .filter((e) => !e.deletedAt)
          .map((e) => ({
            id: e.id,
            title: e.title,
            day: journalDate(e.createdAt),
          })),
        visit: (where, id) => {
          if (where === 'plans') sidebar.onSelectPlans('plans', id);
          if (where === 'trees') sidebar.onSelectTrees();
          if (where === 'moves') sidebar.onSelectTraining(sidebar.trainingSection);
          if (where === 'journal') {
            if (id) openEntry(id);
            else sidebar.onSelectJournal('entries');
          }
        },
      })}
    >
      {children}
    </Album>
  );
}
