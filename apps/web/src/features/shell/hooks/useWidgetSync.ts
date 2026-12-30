import { useEffect, useState } from 'react';
import { type MorningStartStatus, getLocalDateKey, resolveTodayWellbeing } from '@laifos/core';
import { usePlatform } from '@laifos/platform';
import { useAppearance } from '../../../lib/appearance';
import { habitDates, showToday } from '../../habits/habitDates';
import { HOME_WIDGET_PREFS_EVENT, loadHomeWidgetPrefs } from '../../settings/homeWidgetPrefs';
import { widgetColors } from '../../settings/widgetSnapshot';
import { rhythmEvent, scheduleRhythm } from '../../settings/rhythm';
import type { VaultViewContentProps } from '../VaultViewContent';
import { readActiveWorkoutScratchpad } from '../../training/activeWorkoutScratchpad';

export interface SyncData extends Pick<VaultViewContentProps,'training'|'habitsState'|'plansState'|'journalState'> {
  morning?: MorningStartStatus;
  morningEnd?: number;
  morningLoading?: boolean;
  theme: 'dark'|'light';
}

export function useWidgetSync({training,habitsState,plansState,journalState,theme,morning,morningEnd,morningLoading}:SyncData) {
  const platform = usePlatform();
  const {config,isDark} = useAppearance();
  const [revision,refresh] = useState(0);
  const {habits} = habitsState;
  const {entries} = journalState;
  const {todos} = plansState;
  const {sessions,settings,nextSession} = training;
  const loading = morningLoading || training.loading || habitsState.loading || journalState.loading || plansState.loading;
  useEffect(()=>{
    if (platform.runtime !== 'android') return;
    const change = () => refresh(n=>n+1);
    const resume = () => { if (!document.hidden) change(); };
    const events = [HOME_WIDGET_PREFS_EVENT,rhythmEvent];
    events.forEach(name=>window.addEventListener(name,change));
    document.addEventListener('visibilitychange',resume);
    let day = getLocalDateKey();
    const clock = setInterval(()=>{
      if (day !== getLocalDateKey()) { day=getLocalDateKey(); change(); }
    },60000);
    return ()=>{
      clearInterval(clock);
      events.forEach(name=>window.removeEventListener(name,change));
      document.removeEventListener('visibilitychange',resume);
    };
  },[platform.runtime]);

  useEffect(()=>{
    if (platform.runtime !== 'android' || loading) return;
    const today = getLocalDateKey();
    const due = habits.filter(h=>h.kind !== 'negative' && showToday(h,today));
    const done = due.filter(h=>habitDates(h).includes(today)).length;
    const activity = new Set(habits.flatMap(habitDates));
    const workouts = sessions.map(session=>getLocalDateKey(new Date(session.finishedAt)));
    const journal = entries.filter(e=>e.content.plainText.trim()).map(e=>getLocalDateKey(new Date(e.updatedAt)));
    for (const date of [...workouts,...journal]) activity.add(date);
    const day = (ago:number) => {
      const d = new Date();
      d.setDate(d.getDate()-ago);
      return getLocalDateKey(d);
    };
    let streak = 0, idle = 0;
    while (activity.has(day(streak))) streak++;
    while (activity.size && idle < 3 && !activity.has(day(idle))) idle++;
    const rest = resolveTodayWellbeing(settings)==='rest';
    scheduleRhythm({
      morningDone: morning === 'completed' || morning === 'dismissed' || morning === 'in_progress',
      rest, completed: done>0 && done===due.length, pending:done<due.length,
      journal:journal.includes(today),workout:workouts.includes(today),
      deadlines:todos.flatMap(todo=>!todo.done && !todo.timing?.paused && todo.timing?.until ? [todo.timing.until]:[]),
    });
    const prefs = loadHomeWidgetPrefs();
    if (!prefs.enabled) {
      void platform.homeWidget.clearHomeWidget().catch(()=>undefined);
      return;
    }
    const routine = nextSession.template;
    const weekStart = day((new Date().getDay()+6)%7);
    const week = ['Empuje','Tirón','Pierna','Cuerpo completo'].reduce((bits,label,i)=>{
      const n = sessions.filter((session,index)=>workouts[index]>=weekStart && session.templateName.startsWith(label)).length;
      return bits | (Math.min(n,3) << (i*2));
    },0);
    void platform.homeWidget.syncHomeWidget({
      ...widgetColors(config,isDark),morning,morningEnd,theme,rest,total:due.length,done,streak,idle,week,
      discrete:prefs.discrete!==false,routine:prefs.discrete===false?routine?.name:undefined,
      exercises:routine?.exercises.length,
    }).then(()=>{
      const active = readActiveWorkoutScratchpad();
      if (active?.status !== 'active') return;
      const item = active.items[active.focusIdx];
      if (item) return platform.homeWidget.syncSession?.({steps:item.targetSets,
        step:Math.min(item.targetSets,1+item.sets.filter(set=>set.completed).length),circuit:active.executionStyle==='circuit'});
    }).catch(()=>undefined);
  },[config,isDark,theme,morning,morningEnd,platform,loading,habits,entries,todos,sessions,settings,nextSession.template,revision]);
}
