import { expect, it } from 'vitest';
import { buildEmotionAnalytics, verifiedExcerpts } from '../src/index.ts';

it('merges repeated labels per entry and keeps distinct observations',()=>{
  const createdAt = new Date().toISOString();
  const report = buildEmotionAnalytics([{id:'entry',title:'Paseo',createdAt,emotions:['duda','DUDA','satisfaccion','Satisfacción'],
    emotionCheckIns:['duda','Duda'].map((emotion,i)=>({emotion,signals:[i?'Tensión':'Cansancio'],confirmedAt:createdAt}))}],'all');
  const chips = report.dayTapestry[0].emotions;
  expect(chips.map(c=>c.label).sort()).toEqual(['Duda','Satisfacción']);
  expect(chips.find(c=>c.label==='Duda')?.signals).toEqual(['Cansancio','Tensión']);
});

it('keeps a literal quote only once and discards unsupported text',()=>{
  const quote = 'Cambiaron los planes';
  expect(verifiedExcerpts(quote,{triggerTags:quote,thought:quote,impact:quote,emotion:quote,action:'Inventado'}))
    .toEqual({triggerTags:quote});
});
