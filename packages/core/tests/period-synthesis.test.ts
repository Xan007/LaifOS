import {expect,it} from "vitest";
import {periodJson,PeriodAnalysisSchema,validatePeriodAnalysis,periodSummary} from "../src/index.ts";

const rows=["Cambio de turno sin aviso. Me quedé callado.","Otra vez cambiaron mi turno. No dije nada.",
  "Hablar me ayudó a aclarar qué quería pedir.","No me ayudó salir."].map((text,i)=>({
    text,entryId:String(i),title:"Día "+i,date:"2026-01-0"+(i+1),emotions:[],
  }));
const sources=rows.map(({entryId,title,date,text})=>({entryId,title,date,shortQuote:text}));
const pattern={title:"Silencio ante el cambio de turno",whatHappens:"El turno cambió varias veces.",howYouReact:"Te guardaste lo que pensabas.",evidence:sources.slice(0,2)};
const data={overview:"Los turnos cambiaron dos veces. Te costó responder en el momento.",recurringPatterns:[pattern],
  whatActuallyHelps:[],blindSpotsOrQuestions:["¿Qué querías pedir?"],practicalNextSteps:[{patternIndex:0,toolId:"distance"}]};
const parse=(evidence:typeof sources)=>validatePeriodAnalysis({...data,recurringPatterns:[{...pattern,evidence}]},rows);

it("checks wrapped JSON, rejects malformed responses and extra fields",()=>{
  expect(validatePeriodAnalysis(periodJson("~~~json\n"+JSON.stringify(data)+"\n~~~"),rows)).toEqual(data);
  for(const value of [{},{...data,unknown:true},{...data,overview:"Anotaste Calma en 10 días. Nada más."},
    {...data,practicalNextSteps:[{patternIndex:0,toolId:"invented"}]}]) expect(PeriodAnalysisSchema.safeParse(value).success).toBe(false);
  expect(periodSummary(parse(pattern.evidence))).not.toMatch(/Anotaste|Aún no se repite/);
});
it("checks id, date, title and exact quote, and removes invented extra sources",()=>{
  for(const patch of [{entryId:"fake"},{date:rows[0].date},{title:"Inventado"},{shortQuote:rows[2].text}]) {
    const fake={...sources[1],...patch};
    expect(()=>parse([sources[0],fake])).toThrow();
    expect(parse([...pattern.evidence,fake]).recurringPatterns[0].evidence).toEqual(pattern.evidence);
  }
  expect(()=>parse([sources[0],sources[0]])).toThrow();
  expect(()=>parse([sources[0],{...sources[1],shortQuote:"a".repeat(111)}])).toThrow();
});
it("rejects vague labels, unsupported summaries and copied paragraphs",()=>{
  for(const patch of [{title:"Vínculos"},{whatHappens:rows[0].text}])
    expect(()=>validatePeriodAnalysis({...data,recurringPatterns:[{...pattern,...patch}]},rows)).toThrow();
  expect(()=>validatePeriodAnalysis({...data,recurringPatterns:[]},rows)).toThrow();
});
it("distinguishes explicit relief from a negation or isolated action",()=>{
  const helps=[{text:"Hablar te dio claridad.",evidence:[sources[2]]},{text:"Salir fue útil.",evidence:[{...sources[3],shortQuote:"me ayudó salir."}]},
    {text:"Callarte te sirvió.",evidence:[sources[0]]}];
  expect(validatePeriodAnalysis({...data,whatActuallyHelps:helps},rows).whatActuallyHelps).toEqual([helps[0]]);
});
