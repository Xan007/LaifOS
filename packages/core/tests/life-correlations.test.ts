import { expect, it } from "vitest";
import { lifeCorrelations, type Observation } from "../src/index.ts";

const rows: Observation[] = Array.from({length:6},(_,i)=>({
  id:String(i), date:"2026-01-0"+(i+1), hour:i<3?16:23, label:i<3?"Calma":"Ansiedad",
  triggers:[],reactions:[],help:[],text:"",
}));
const training = rows.slice(0,3).map(r=>r.date);
const leaves = rows.slice(3).map(r=>r.date);

it("counts each civil date once and compares both groups",()=>{
  const results=lifeCorrelations([...rows,...rows],{training,leaves});
  expect(results).toHaveLength(3);
  expect(results[0].text).toContain("3 de 3 días con entreno y en 0 de 3");
  expect(results[1].text).toContain("Ansiedad aparece en 3 de 3 días con hojas");
  expect(results[2].text).toContain("Ansiedad aparece en 3 de 3 días con entradas de 23");
  expect(lifeCorrelations(rows.map(r=>({...r,label:"Calma"})),{training,leaves})).toEqual([]);
});

it("does not turn repeated entries or missing hours into comparable days",()=>{
  expect(lifeCorrelations([...rows.slice(1),...rows.slice(1)],{training,leaves})).toEqual([]);
  expect(lifeCorrelations(rows.map(r=>({...r,hour:undefined})),{training:[],leaves:[]})).toEqual([]);
});

it("only counts relief marked on distinct difficult days",()=>{
  const result=lifeCorrelations(rows.map(r=>({...r,hour:undefined,help:["Todavía no pasa","Poner un límite"]})),{training:[],leaves:[]});
  expect(result).toHaveLength(1);
  expect(result[0].text).toContain("3 días difíciles anotaste que te ayudó «Poner un límite»");
});

it("distinguishes explicit rest from unrecorded sessions",()=>{
  expect(lifeCorrelations(rows,{training,leaves:[],rest:leaves})[0].text).toContain("descanso registrado");
  expect(lifeCorrelations(rows,{training,leaves:[],rest:leaves.slice(0,1)})[0].text).toContain("sin sesión registrada");
});
