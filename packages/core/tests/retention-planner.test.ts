import { expect, it } from 'vitest';
import { planRetention, defaultRhythm, restAlert, silent } from '../src/notifications/retentionPlanner';

const now = new Date(2026,0,1,6);
const prefs = {...defaultRhythm, enabled:true, morning:true, returns:true, workout:true};
const state = {rest:false,completed:false,workout:false,journal:false,pending:true,deadlines:[]};
it('limits daily prompts, respects silence and does not duplicate delivered slots',()=>{
  const plan = planRetention(now,prefs,state);
  expect(plan.filter(n=>n.at.getDate()===1)).toHaveLength(2);
  expect(planRetention(now,prefs,state,[0,1]).some(n=>n.at.getDate()===1)).toBe(false);
  expect(planRetention(now,{...prefs,start:'07:29',end:'22:30'},state)).toEqual([]);
  expect(silent('07:30',prefs)).toBe(false);
  expect(silent('13:00',{...prefs,quietStart:'12:00',quietEnd:'14:00'})).toBe(true);
});
it.each(['rest','completed','journal','workout'])('cancels today for %s',key=>{
  expect(planRetention(now,prefs,{...state,[key]:true}).some(n=>n.at.getDate()===1)).toBe(false);
});
it('limits ignored returns and excludes private fields',()=>{
  const input = {...state, note:'secret',deadlines:['2026-01-02']};
  const plan = planRetention(now,{...prefs,deadlines:true},input);
  expect(plan.filter(n=>n.kind==='return').map(n=>n.at.getDate())).toEqual([4,7,18,21]);
  expect(plan.filter(n=>n.kind==='deadline')).toHaveLength(1);
  expect(JSON.stringify(plan)).not.toContain('secret');
  expect(plan.some(n=>n.at.getDate()>7 && n.at.getDate()<18)).toBe(false);
});
it('only alerts during a live background rest',()=>{
  expect(restAlert(100,50,true,prefs)).toBe(100);
  expect(restAlert(null,50,true,prefs)).toBeNull();
  expect(restAlert(100,50,false,prefs)).toBeNull();
  expect(restAlert(100,100,true,prefs)).toBeNull();
});

it('fades only morning prompts over three weeks without requiring check-ins', () => {
  const days = Array.from({ length: 28 }, (_, day) => {
    const date = new Date(2026, 0, day + 1, 6);
    const items = planRetention(date, prefs, { ...state, morningSince: '2026-01-01' });
    expect(items.some(item => item.kind === 'closing')).toBe(true);
    return items.some(item => item.kind === 'morning' && item.at.getDate() === day + 1);
  });
  expect([0, 7, 14, 21].map(start => days.slice(start, start + 7).filter(Boolean).length))
    .toEqual([7, 3, 2, 0]);
});
