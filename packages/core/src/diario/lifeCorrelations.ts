import { usableHelp } from "./groundedGuidance.ts";
import { contextKey, specificContext } from "../journal/context-tags.ts";
import { canonicalEmotion } from "../journal/emotion-history.ts";

export interface Observation {
  id: string;
  date: string;
  hour?: number;
  label: string;
  text: string;
  triggers: string[];
  reactions: string[];
  help: string[];
}
export interface ActivityDays { training: string[]; leaves: string[]; rest?: string[] }

function rank(rows: Observation[], values: (row: Observation) => string[]) {
  const groups = new Map<string, {label:string; dates:Set<string>; ids:Set<string>; emotions:Set<string>}>();
  for (const row of rows) for (const raw of values(row)) {
    const label = raw.trim().replace(/\s+/g, " ");
    if (!specificContext(label)) continue;
    const key = contextKey(label);
    const item = groups.get(key) ?? {label, dates:new Set<string>(), ids:new Set<string>(), emotions:new Set<string>()};
    item.dates.add(row.date);
    item.ids.add(row.id);
    if (row.label) item.emotions.add(canonicalEmotion(row.label).label);
    groups.set(key,item);
  }
  return [...groups.values()].sort((a,b)=>b.dates.size-a.dates.size);
}

export function lifeCorrelations(rows: Observation[], activity: ActivityDays) {
  const findings: {text:string; emotion:string}[] = [];
  function compare(left: Observation[], right: Observation[], yes: string, no: string) {
    const days = (items:Observation[])=>new Set(items.map(r=>r.date)).size;
    const n = days(left), m = days(right);
    if (Math.min(n,m)<3) return;
    const counts = (items:Observation[])=>new Map(rank(items,r=>[canonicalEmotion(r.label).label])
      .map(item=>[item.label,item.dates.size]));
    const first=counts(left), second=counts(right);
    const best = [...new Set([...first.keys(),...second.keys()])].map(label=>{
      const a=first.get(label) ?? 0, b=second.get(label) ?? 0;
      return {label,a,b,diff:a/n-b/m};
    }).filter(x=>Math.max(x.a,x.b)>=3 && Math.abs(x.diff)>=0.2)
      .sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))[0];
    if (!best) return;
    const {label,a,b}=best;
    findings.push({emotion:label,text:label+" aparece en "+a+" de "+n+" días "+yes+" y en "+b+" de "+m+" "+no+"."});
  }
  const split = (dates:string[],yes:string,no:string) => {
    const active = new Set(dates);
    compare(rows.filter(r=>active.has(r.date)),rows.filter(r=>!active.has(r.date)),yes,no);
  };
  const rest = new Set(activity.rest);
  if (rest.size>=3) {
    const trained = new Set(activity.training);
    compare(rows.filter(r=>trained.has(r.date)),rows.filter(r=>rest.has(r.date)&&!trained.has(r.date)),
      "con entreno","de descanso registrado");
  } else split(activity.training,"con entreno","sin sesión registrada");
  split(activity.leaves,"con hojas en tus árboles","sin hojas registradas");
  compare(rows.filter(r=>r.hour!==undefined && (r.hour>=23||r.hour<5)),
    rows.filter(r=>r.hour!==undefined && r.hour>=12 && r.hour<19),
    "con entradas de 23 a 5 h","con entradas de 12 a 19 h");
  const relief = rank(rows.filter(row=>canonicalEmotion(row.label).valence==="draining"),r=>r.help.filter(usableHelp))[0];
  if (relief && relief.dates.size>=3) findings.push({emotion:[...relief.emotions][0],
    text:"En "+relief.dates.size+" días difíciles anotaste que te ayudó «"+relief.label+"»."});
  return findings.slice(0,3);
}
