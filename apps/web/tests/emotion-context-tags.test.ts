import { expect, it } from 'vitest';
import { emotionCheckInSchema, contextTags, userSettingsSchema } from '@laifos/core';
import { frequentTags } from '../src/features/journal/hooks/useContextTags';

const old = {emotion:'Enojo',confirmedAt:new Date().toISOString(),signals:['Mandíbula'],
  triggerTags:['Vínculos','Estudio / trabajo'],triggerNote:'Tesis',helpedNote:'Jugar con amigos'};

it('round trips notes and old fields and hides suggestions independently',()=>{
  const saved=emotionCheckInSchema.parse(JSON.parse(JSON.stringify(old)));
  expect(saved).toMatchObject(old);
  expect(frequentTags([saved],'triggerTags',[])).toEqual(['Tesis']);
  expect(frequentTags([saved],'helpedBy',[])).toEqual(['Jugar con amigos']);
  const hidden=userSettingsSchema.shape.hiddenContextTags.parse(['triggerTags:tesis'])!;
  expect(frequentTags([saved],'triggerTags',hidden)).toEqual([]);
  expect(saved.triggerNote).toBe('Tesis');
});

it('ranks normalized choices by use and varies suggestions by emotion',()=>{
  const history=[old,{...old,triggerNote:'Tarea'},{...old,triggerNote:' tarea '}];
  expect(frequentTags(history,'triggerTags',[])).toEqual(['Tarea','Tesis']);
  expect(contextTags('Enojo').signals.slice(0,5)).toContain('Apreté la mandíbula');
  expect(contextTags('Soledad').signals[0]).toBe('Me encerré en mí');
  expect(contextTags('Calma').triggerTags[0]).toBe('Logré algo hoy');
});
