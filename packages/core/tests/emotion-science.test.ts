import {expect,it} from "vitest";
import {EMOTION_GUIDE, SCIENCE_REFERENCES, findEmotionGuide, emotionScience} from "../src/index.ts";

it("covers the complete catalog and keeps references resolvable offline",()=>{
  expect(Object.keys(SCIENCE_REFERENCES)).toEqual(expect.arrayContaining([
    "lieberman-2007","kashdan-barrett-2015","nummenmaa-2014","gross-1998","aldao-2010",
    "kross-ayduk-2011","balban-2023","linehan-2015","brackett-2019","sauer-zavala-2019",
  ]));
  for (const ref of Object.values(SCIENCE_REFERENCES)) {
    expect(ref.finding.length).toBeGreaterThan(25);
    expect(ref.authors && ref.journal && ref.year && ref.id).toBeTruthy();
  }
  for (const label of ["Duda","Aceptación","Determinación","Satisfacción","Prudencia"]) expect(findEmotionGuide(label)).toBeDefined();
  for (const item of EMOTION_GUIDE) {
    expect(item.whatItSignals).not.toEqual(emotionScience("custom").whatItSignals);
    expect(item.howToDistinguish && item.typicalUrge).toBeTruthy();
    expect(item.bodySignals.length).toBeGreaterThanOrEqual(2);
    expect(item.evidenceTools).toHaveLength(3);
    expect(item.evidenceTools[0].level).toBe("cuerpo");
    for (const tool of item.evidenceTools) {
      expect(SCIENCE_REFERENCES[tool.refId]).toBeDefined();
      expect(tool.title && tool.howToDoIt).toBeTruthy();
    }
  }
});
