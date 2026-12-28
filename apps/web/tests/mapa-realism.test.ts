import {it,expect} from 'vitest';
import {emotionCheckInSchema, guidancePayload} from '@laifos/core';
import {frequentTags} from '../src/features/journal/hooks/useContextTags';

it('uses saved personal notes for the matching character, independently of suggestion visibility',()=>{
  const saved=emotionCheckInSchema.parse(JSON.parse(JSON.stringify({emotion:'Ansiedad',confirmedAt:new Date().toISOString(),
    helpedNote:'Jugar con amigos',signals:[],triggerTags:['Vínculos']})));
  expect(frequentTags([saved],'helpedBy',[])).toEqual(['Jugar con amigos']);
  expect(frequentTags([saved],'helpedBy',['helpedBy:jugar con amigos'])).toEqual([]);
  expect(guidancePayload('Ansioso',[],[saved]).history).toEqual(['Jugar con amigos']);
  expect(guidancePayload('Alegría',[],[saved]).history).toEqual([]);
  expect(saved.triggerTags).toEqual(['Vínculos']);
});
