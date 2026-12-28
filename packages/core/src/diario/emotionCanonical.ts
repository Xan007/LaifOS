import { findEmotionGuide } from "../journal/emotion-guide.ts";

const families: Record<string,string[]> = {
  Enojo: ["ira","rabia","enojado","enojada","enfadado","enfadada","molesto","molesta"],
  Ansiedad: ["ansioso","ansiosa","inquietud","inquieto","inquieta"],
  Tristeza: ["triste"],
  Agotamiento: ["cansancio","cansado","cansada","fatiga","exhausto","exhausta"],
  Calma: ["paz","tranquilidad","tranquilo","tranquila"],
  Alegría: ["feliz","felicidad","contento","contenta"],
  Gratitud: ["agradecido","agradecida","agradecimiento"],
  Duda: ["pensativo","pensativa","dudoso","dudosa","dudas"],
  Frustración: ["impotencia","decepcion","decepcionado","decepcionada","desamparo"],
  Satisfacción: ["satisfecho","satisfecha"],
};
const key = (s:string) => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
const aliases = new Map(Object.entries(families).flatMap(([name,words]) =>
  [name,...words].map(word => [key(word),name] as const)));

export function canonicalizeEmotionLabel(raw:string):string {
  const clean = raw.trim().replace(/\s+/g," ").normalize("NFC").toLocaleLowerCase("es");
  const label = findEmotionGuide(clean)?.label ?? clean;
  return aliases.get(key(label)) ?? label.charAt(0).toLocaleUpperCase("es") + label.slice(1);
}
