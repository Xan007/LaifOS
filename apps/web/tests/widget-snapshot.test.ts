import { expect,it } from 'vitest';
import { sceneFor, toHex } from '../src/features/settings/widgetSnapshot';
import { sanitizeHomeWidgetPayload } from '../../../packages/platform/src/android-widget';

it('covers the eight scene priorities',()=>{
  expect([sceneFor(8,0,2,false,false,0,0),sceneFor(12,0,2,false,false,0,0),
    sceneFor(18,2,2,false,false,3,0),sceneFor(10,1,2,false,false,3,0),
    sceneFor(9,0,2,true,false,0,0),sceneFor(22,0,2,false,false,0,0),
    sceneFor(9,0,2,false,false,0,3),sceneFor(22,0,2,false,true,0,0)])
    .toEqual(['morning','pending','done','rhythm','rest','night','gentle_return','workout_live']);
});
it('converts OKLCH and sends only allowlisted fields',()=>{
  expect(toHex('oklch(1 0 0)')).toBe('#ffffff');
  expect(toHex('oklch(0.62796 0.25768 29.23)')).toBe('#ff0000');
  const raw = {theme:'dark' as const, routine:'Empuje',diary:'secret',phrase:'secret',key:'secret',
    limits:['secret'],note:'secret',primaryHex:'secret',total:3,done:7};
  expect(sanitizeHomeWidgetPayload(raw).routine).toBeUndefined();
  expect(sanitizeHomeWidgetPayload({...raw,discrete:false}).routine).toBe('Empuje');
  expect(JSON.stringify(sanitizeHomeWidgetPayload({...raw,discrete:false,routine:'secret'}))).not.toContain('secret');
  expect(sanitizeHomeWidgetPayload(raw).done).toBe(3);
});
