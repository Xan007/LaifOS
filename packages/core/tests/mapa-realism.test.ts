import {expect,it} from "vitest";
import {
  guidancePayload, guidancePreview, guidanceResult, inferEntryAnalysis,
  normalizeAndDeduplicateAnalysis, verifiedDetails, emotionContext, SCIENCE_REFERENCES,
} from "../src/index.ts";

it("grounds two options and never crosses histories or uses unconfirmed advice",()=>{
  const base={emotion:"Rabia",signals:[],confirmedAt:"2026-01-01",helpedBy:["Salir a despejarme"]};
  const payload=guidancePayload("Enojo",["Tensión en casa"],[
    base,{...base,emotion:"Calma",helpedBy:["Ver una serie"]},
    {...base,inferred:true,helpedBy:["Descansar una hora"]},{...base,helpedBy:["Todavía no pasa"]},
    {...base,helpedBy:[],helpedNote:"No me ayudó escribir"},
  ]);
  const preview=guidancePreview(payload);
  expect(preview).not.toMatch(/refId|balban|linehan|brackett|[{}]/i);
  expect(preview).toContain("Tensión en casa");
  expect(preview).toContain("Salir a despejarme");
  expect(payload.history).toEqual(["Salir a despejarme"]);
  for(const tool of payload.tools) expect(SCIENCE_REFERENCES[tool.refId]).toBeDefined();
  const result=guidanceResult(payload,'{"history":"Inventado","tools":[0,99],"situation":88}');
  expect(result.tools).toHaveLength(2);
  expect(result.past).toBe("Salir a despejarme");
  expect(result.situation).toBe("Tensión en casa");
  expect(guidanceResult(guidancePayload("Enojo",[],[]),'{"history":0}').past).toBeUndefined();
});

it("keeps a single literal quote and rejects fabricated or negated relief",async()=>{
  const body="Sentí rabia. No me ayudó caminar.";
  const data={narrativeSummary:"Te ayudó ir de viaje.",keyQuote:"Sentí rabia.",whatHelped:"Viajar",
    emotions:[{label:"Enojo",quote:"Sentí rabia.",helpedBy:{label:"Caminar",quote:"me ayudó caminar"}}]};
  const result=await inferEntryAnalysis(body,async()=>({content:JSON.stringify(data),provider:"openai",
    model:"demo",attempts:[],fallbackUsed:false}),new AbortController().signal,["Enojo"]);
  expect(result.analysis?.keyQuote).toBe("Sentí rabia.");
  expect(result.analysis?.whatHelped).toBeUndefined();
  expect(result.predictions[0].details.helpedBy).toBeUndefined();
  expect(JSON.stringify(result.analysis)).not.toMatch(/viaje|Viajar/);
  expect(normalizeAndDeduplicateAnalysis({emotions:["Rabia","enojo"],keyQuote:"Sentí rabia.",
    narrativeSummary:"Sentí rabia.",reaction:"Sentí rabia."},body)).toEqual({emotions:["Enojo"],keyQuote:"Sentí rabia."});
  expect(verifiedDetails(emotionContext("Enojo",{html:"<p>"+body+"</p>"}),data.emotions[0])).toEqual({});
});

it("rejects a predicted label attached to an unrelated or negated quote",async()=>{
  for(const body of ["Cerré el cuaderno.","No sentí rabia."]) {
    const result=await inferEntryAnalysis(body,async()=>({provider:"openai",model:"demo",attempts:[],fallbackUsed:false,
      content:JSON.stringify({emotions:[{label:"Enojo",quote:body.includes("rabia")?"sentí rabia":body}]})}),new AbortController().signal);
    expect(result.predictions).toEqual([]);
  }
});
