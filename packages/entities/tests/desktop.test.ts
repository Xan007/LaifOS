import {it,expect,vi} from 'vitest'
import {EntityProfile,PetWorld,RuntimeEngine,shelfPlatforms} from '../src/index.ts'
const idle = {
  state: 'idle',
  frameCount: 2,
  frameWidth: 256,
  frameHeight: 256,
  fps: 6,
  loop: true,
  spriteBlobId: 'sheet-id',
  projectBlobId: 'project-id',
};
const profile = EntityProfile.parse({
  id: 'test',
  name: 'test',
  active: true,
  movementMode: 'wander',
  scale: 'md',
  autonomyLevel: 'balanced',
  respectDespejar: true,
  clips: { idle },
  dialogues: [{ trigger: 'habit:positive', lines: ['one', 'two'] }],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const pc = { width: 1280, height: 800, top: 56, dock: 0 };

it('lands on a window shelf and falls when the window moves or closes',()=>{
 const shelf={left:0,right:700,top:400}
 for(const next of [null,{...shelf,left:30}]){
 const engine=new RuntimeEngine({...profile,movementMode:'stationary'})
 const b={...pc,top:0,platforms:shelfPlatforms(shelf,72)}
 engine.drag(.2,330/728)
 engine.release()
 const rest=engine.tick(16,b)
 expect(rest.supported).toBe(true)
 expect(rest.y).toBe(328)
 b.platforms=shelfPlatforms(next,72)
 const fall=engine.tick(16,b)
 expect(fall.supported).toBe(false)
 expect(fall.y).toBeGreaterThan(rest.y)
 expect(fall.y).toBeLessThan(330)
 for(let i=0;i<120;i++)engine.tick(16,b)
 expect(engine.tick(16,b).y).toBe(728)
 }
})
it('respects the greeting cooldown and exact persisted CSS sizes',()=>{
 const world=new PetWorld(()=>0)
 const a=new RuntimeEngine(profile),b=new RuntimeEngine(profile)
 const greet=vi.spyOn(a,'play')
 for(const now of [1,1000,5000,44000,47000]){
 a.tick(1200,pc);b.tick(1200,pc)
 world.update(a,100,728,72,false,now,true,false)
 world.update(b,175,728,72,false,now,true,false)
 if(now===44000)expect(greet).toHaveBeenCalledTimes(1)
 }
 expect(greet).toHaveBeenCalledTimes(2)
 for(const [scale,size] of [['sm',48],['md',72],['lg',96]] as const){
 const saved=EntityProfile.parse(JSON.parse(JSON.stringify({...profile,scale,sleeping:true})))
 expect(saved.sleeping).toBe(true)
 expect(new RuntimeEngine(saved).tick(1,pc).y).toBe(800-size)
 }
})
