import 'fake-indexeddb/auto';
import {expect,it} from 'vitest';
import {IndexedDbVaultAdapter, VaultManager, albumSceneSchema,todoItemSchema, type TodoItem} from '@laifos/core';
import {completedPlans,jarGroups,orderedPlans,papers} from '../src/features/album/history';
import {blank,reset,stage} from '../src/features/plans/model';
import {canRestart,recordFill} from '../src/features/plans/planDates';
import {completionChange,taskView} from '../src/features/plans/taskDates';
import {daily,local,shift} from '../src/features/schedule/calendar';

const first='2027-12-30';
function dailyTask(id:string):TodoItem{
  const stamp=local(first).toISOString();
  return {id,text:id,bucket:'today',done:false,createdAt:stamp,updatedAt:stamp,timing:{repeat:daily(first)}};
}
function finish(todo:TodoItem,day:string,minute:number){
  const stamp=new Date(local(day).getTime()+minute*60000).toISOString();
  const current=taskView(todo,day);
  return {...todo,...completionChange(current,day,stamp),updatedAt:stamp};
}

it('reopens an encrypted collection across 65 dates, a missed week, New Year and leap day',async()=>{
  const storage=new IndexedDbVaultAdapter(crypto.randomUUID());
  const key=crypto.randomUUID();
  const options={kdfParams:{v:1,alg:'argon2id',memorySize:1024,iterations:1,parallelism:1}} as const;
  let manager=new VaultManager(storage,options);
  try{
    await manager.createVault(key);
    const scene=albumSceneSchema.parse({id:'album-scene',updatedAt:local(first).toISOString(),background:'moss',order:['b','a'],stickers:[]});
    await manager.getRepo().put('album_scene',albumSceneSchema,scene);
    let entries=[dailyTask('a'),dailyTask('b')];
    let count=0;
    let previous:string[][]=[];
    for(let i=0;i<65;i++){
      const day=shift(first,i);
      if(i>=15&&i<22)continue;
      if(i%5===0||i===22||i===64){
        manager.lockVault();
        manager=new VaultManager(storage,options);
        await manager.unlockVault(key);
        if(i)entries=(await manager.getRepo().list('todo_item',todoItemSchema)).sort((a,b)=>a.id.localeCompare(b.id));
        expect(await manager.getRepo().get('album_scene',albumSceneSchema,scene.id)).toEqual(scene);
      }
      for(const [n,todo] of entries.entries()){
        expect(taskView(todo,day).done).toBe(false);
        const result=finish(todo,day,i%2?n:2-n);
        expect(taskView(result,day).done).toBe(true);
        if(i%3===0)expect(papers([finish(result,day,8)])).toEqual(papers([todo]));
        await manager.getRepo().put('todo_item',todoItemSchema,result);
        entries[n]=result;
        count++;
      }
      const rows=papers(entries);
      expect(rows).toHaveLength(count);
      expect(rows[0].day).toBe(day);
      const groups=jarGroups(rows).filter(group=>group.length===10).map(group=>group.map(p=>p.id));
      expect(groups.slice(0,previous.length)).toEqual(previous);
      previous=groups;
    }
    expect(papers(entries).filter(p=>p.day==='2028-02-29')).toHaveLength(2);
    expect(count).toBe(116);
  }finally{await storage.clearAll();await storage.close()}
},30000);

it('preserves the last complete round while starting or undoing the next one',()=>{
 const plan={...blank(),title:'P',timing:{repeat:daily(first)},stages:[stage('Steps','One')]};
 const draw=(day:string,prev:typeof plan)=>{
   const next=structuredClone(prev);
   next.stages[0].steps[0].art={drawing:day};
   return recordFill(prev,next,day);
 };
 const done=draw(first,plan);
 expect(canRestart(done,first)).toBe(false);
 expect(canRestart(done,shift(first,1))).toBe(true);
 const pending=reset(done);
 expect(completedPlans([pending])).toHaveLength(1);
 const second=draw(shift(first,1),{...pending,timing:plan.timing});
 const undone=recordFill(second,{...second,stages:plan.stages},shift(first,1));
 expect(undone.completions).toEqual([first]);
 expect(undone.keepsake?.lastRound?.[0].steps[0].fill?.drawing).toBe(first);
 expect(orderedPlans([plan],[plan.id,plan.id])).toHaveLength(1);
});

it('keeps different times for quota completions on the same day',()=>{
 const item=dailyTask('quota');
 item.timing={repeat:{kind:'quota',period:'month',times:2}};
 const once=finish(item,first,1);
 const twice=finish(once,first,2);
 expect(once.done).toBe(false);
 expect(twice.done).toBe(true);
 expect(papers([twice])[0].id).toBe('quota:1');
 expect(papers([finish(twice,first,3)])).toEqual(papers([once]));
 expect(taskView(twice,'2028-01-01').done).toBe(false);
});
