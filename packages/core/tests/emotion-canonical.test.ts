import { it,expect } from "vitest";
import { canonicalizeEmotionLabel } from "../src/index.ts";

it.each([
  ["enojado","Enojo"],["RABIA","Enojo"],["ira","Enojo"],["Ansioso","Ansiedad"],["inquietud","Ansiedad"],
  ["Triste","Tristeza"],["Cansado","Agotamiento"],["cansancio","Agotamiento"],["Tranquilo","Calma"],
  [" PAZ ","Calma"],["feliz","Alegría"],["contenta","Alegría"],["duda","Duda"],["pensativo","Duda"],
  ["satisfacción","Satisfacción"],["SATISFACCION","Satisfacción"],["agradecido","Gratitud"],
  ["impotencia","Frustración"],["decepción","Frustración"],["desamparo","Frustración"],["  DÍA  GRIS ","Día gris"],
])("unifies %s as %s without changing the source",(raw,label)=>{
  expect(canonicalizeEmotionLabel(raw)).toBe(label);
  expect(canonicalizeEmotionLabel(label)).toBe(label);
});
