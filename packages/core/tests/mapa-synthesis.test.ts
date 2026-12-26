import { expect, it, vi } from "vitest";
import { inferEntryAnalysis, normalizeAndDeduplicateAnalysis, parsePeriodReading, cachedReading, journalEntrySchema } from "../src/index.ts";

const quote = "Apreté la mandíbula y dejé el mensaje sin enviar.";
const body = quote + " Me dio rabia. Caminar me calmó.";
const reading = {
  trigger: "Cambio inesperado de planes", reaction: "Tensión física antes de responder", whatHelped: "Dar un paseo",
  narrativeSummary: "Te molestó que lo cambiaran todo a última hora. Al volver de la calle estabas más tranquilo.",
  keyQuote: quote,
};

it("parses one grounded synthesis from wrapped JSON and ignores fabricated quotes", async () => {
  const response = { ...reading, emotions:[{label:"Enojo", quote:"Me dio rabia.", helpedBy:{quote:"Caminar me calmó."}}] };
  const chat = vi.fn().mockResolvedValue({content:"Aquí va\n\x60\x60\x60json\n"+JSON.stringify(response)+"\n\x60\x60\x60"});
  const result = await inferEntryAnalysis(body,chat,new AbortController().signal,["Enojo"]);
  expect(result.analysis).toMatchObject(reading);
  expect(chat.mock.calls[0][0].systemPrompt).toContain("narrativeSummary");
  expect(normalizeAndDeduplicateAnalysis({keyQuote:"Otro texto"},body)).not.toHaveProperty("keyQuote");
});

it("reserves one literal quote across fields, sentences and emotions",()=>{
  expect(normalizeAndDeduplicateAnalysis({
    trigger:quote, reaction:quote.toUpperCase(), narrativeSummary:"Dejé el mensaje sin enviar.", keyQuote:quote,
    emotions:["duda","DUDA","satisfaccion","Satisfacción"],
  },body)).toEqual({keyQuote:quote, emotions:["Duda","Satisfacción"]});
});

it("reuses the period until its fingerprint changes",()=>{
  const generate = vi.fn(()=>parsePeriodReading('prefijo {"trigger":"Avisos tardíos","reaction":"Aprietas los dientes"} fin'));
  const hit = {hash:"30d-1", reading:generate()};
  expect(cachedReading(hit,"30d-1") ?? generate()).toEqual(hit.reading);
  expect(generate).toHaveBeenCalledTimes(1);
  expect(cachedReading(hit,"14d-1")).toBeNull();
  expect(cachedReading(hit,"30d-2")).toBeNull();
  expect(()=>parsePeriodReading("incompleto")).toThrow();
});

it("loads old reviews and cancels before a provider call",async()=>{
  const now = new Date().toISOString();
  const old = journalEntrySchema.parse({id:"old",title:"Antes",content:{doc:{},plainText:body},emotions:[],
    toReread:false,analysisHash:"legacy",createdAt:now,updatedAt:now});
  expect(old.analysis).toBeUndefined();
  const chat = vi.fn();
  await expect(inferEntryAnalysis(body,chat,AbortSignal.abort())).rejects.toMatchObject({name:"AbortError"});
  expect(chat).not.toHaveBeenCalled();
});
