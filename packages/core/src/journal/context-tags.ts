import { findEmotionGuide } from "./emotion-guide.ts";
import { normalizeKey } from "./emotion-history.ts";

const relationships = ["Tensión en casa", "Me sentí ignorado", "Dudas en pareja / citas", "Choque con alguien",
  "Extrañé a alguien", "Buen momento con amigos"];
const routine = ["Presión de estudio / entregas", "Demasiadas cosas a la vez", "Me trasnoché", "Un imprevisto",
  "Sobreanalicé demasiado", "Me sentí estancado", "Logré algo hoy"];
const positive = ["Logré algo hoy", "Buen momento con amigos", "Tuve tiempo para mí", "Terminé algo pendiente", "Me sentí escuchado"];
const reactions: Record<string, string[]> = {
  soledad: ["Me encerré en mí", "Sentí un vacío", "Quise escribirle a alguien", "Me distraje con el cel"],
  enojo: ["Tuve ganas de explotar", "Me lo guardé por dentro", "Apreté la mandíbula", "Respondí seco", "Se me tensó el cuerpo"],
  ansiedad: ["Tenía la mente a mil", "Sentí un nudo en el pecho", "Evité enfrentarlo", "Pedí opinión antes de actuar"],
  agotamiento: ["Me costó concentrarme", "Dejé cosas a medias", "Quise acostarme", "Me pesaba el cuerpo"],
  confusion: ["Le di vueltas", "Pedí otra opinión", "Aplacé la decisión", "Me quedé en blanco"],
};
const light = ["Me llené de energía", "Me sentí presente", "Me dieron ganas de crear", "Quise compartirlo", "Respiré más despacio"];
const other = ["Necesité estar a solas", "Busqué compañía", "Me quedé en silencio", "Me costó concentrarme"];
const helpedBy = ["Desahogarme con alguien de confianza", "Entrenar / mover el cuerpo", "Salir a despejarme",
  "Dormir / parar un rato", "Escribirlo aquí", "Distraerme jugando / viendo algo", "Poner un límite",
  "Resolver lo pendiente", "Suspiro / respiración lenta", "Todavía no pasa"];

export function contextTags(emotion: string) {
  const guide = findEmotionGuide(emotion);
  const key = normalizeKey(guide?.label ?? emotion);
  const open = guide?.visualKind === "open" || key === "aceptacion";
  const first = open ? positive : /ansiedad|agotamiento|cansancio|confusion/.test(key) ? routine : relationships;
  return {
    triggerTags: [...new Set([...first, ...relationships, ...routine, ...positive])],
    signals: [...new Set([...(open ? light : reactions[key === "cansancio" ? "agotamiento" : key] ?? other),
      ...other, ...Object.values(reactions).flat(), ...light])],
    helpedBy,
  };
}

export function contextKey(value: string) {
  return normalizeKey(value).replace(/\s+/g, " ").replace(/[.!?]+$/, "");
}

export function specificContext(value: string) {
  return !["", "otros", "sin motivo claro", "vinculos", "estudio / trabajo", "hablar con alguien",
    "mandibula", "descansar", "todavia no pasa"].includes(contextKey(value));
}
