import type { McpToolDef } from "./tools.ts";
import { z } from "zod";
import {
  COOK_ANCHORS,
  COOK_FOODS,
  COOK_MOTIONS,
  COOK_SURFACE_ANCHORS,
  cookLayerObjectSchema,
  cookSceneSchema,
  cookShotSchema,
  type CookScene,
} from "@laifos/core";

const fields = cookShotSchema.shape;
const choice = (options: readonly string[]) => ({ type: "string", enum: [...options] });

const shapeInput = {
  type: "object",
  description: "Forma local entre -25 y 25. Por defecto path (M L Q C Z). También acepta primitivas type=circle, ellipse, rect o line.",
  properties: {
    type: choice(["path", "circle", "ellipse", "rect", "line"]),
    path: { type: "string", description: "Solo para path (hasta 384 caracteres)." },
    cx: { type: "number", minimum: -25, maximum: 25 },
    cy: { type: "number", minimum: -25, maximum: 25 },
    r: { type: "number", minimum: 0.2, maximum: 25 },
    rx: { type: "number", minimum: 0.2, maximum: 25 },
    ry: { type: "number", minimum: 0.2, maximum: 25 },
    x: { type: "number", minimum: -25, maximum: 25 },
    y: { type: "number", minimum: -25, maximum: 25 },
    w: { type: "number", minimum: 0.2, maximum: 50 },
    h: { type: "number", minimum: 0.2, maximum: 50 },
    x1: { type: "number", minimum: -25, maximum: 25 },
    y1: { type: "number", minimum: -25, maximum: 25 },
    x2: { type: "number", minimum: -25, maximum: 25 },
    y2: { type: "number", minimum: -25, maximum: 25 },
    fill: { type: "string", description: "#RRGGBB o none." },
    stroke: { type: "string", description: "#RRGGBB." },
    width: { type: "number", minimum: 0.2, maximum: 5 },
  },
};

const shotInput = {
  type: "object",
  description: "Ilustración animada sin texto. Una acción principal por paso. Para precalentar usa action=preheat con vessel=oven o airfryer (sin food). Usa tint (#RRGGBB) para teñir alimentos y toFinish para mostrar la transformación visual (ej. plain -> golden o melted).",
  properties: {
    action: choice(fields.action.options),
    seconds: { type: "number", minimum: 2, maximum: 12, description: "Duración visual de la toma (2 a 12 s). No cambia los temporizadores." },
    surface: { ...choice(fields.surface.unwrap().options), description: "En custom usa clear para lienzo vacío o board para la tabla." },
    layers: {
      type: "array",
      maxItems: 8,
      description: "Objetos simultáneos de atrás hacia delante. Usa motion + anchor para físicas sin adivinar coordenadas, o frames manuales.",
      items: {
        type: "object",
        required: ["object"],
        properties: {
          object: choice(cookLayerObjectSchema.options),
          tint: { type: "string", description: "Color #RRGGBB opcional para teñir el objeto preservando luces y sombras." },
          easing: choice(["linear", "smooth", "snap"]),
          motion: { ...choice(COOK_MOTIONS), description: "Preset físico automático (press, sprinkle, shake, rise, wobble, flip, stir)." },
          anchor: { ...choice(COOK_ANCHORS), description: "Superficie de referencia para el preset motion." },
          dx: { type: "number", minimum: -40, maximum: 40, description: "Desplazamiento horizontal fino desde anchor." },
          dy: { type: "number", minimum: -40, maximum: 40, description: "Desplazamiento vertical fino desde anchor." },
          size: { type: "number", minimum: 0.2, maximum: 1.8, description: "Escala base cuando usas motion." },
          shapes: {
            type: "array",
            minItems: 1,
            maxItems: 12,
            description: "Solo para object=drawing. Primitivas circle/ellipse/rect/line o path M L Q C Z en -25..25.",
            items: shapeInput,
          },
          frames: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            description: "Keyframes manuales equidistantes (opcional si usas motion). x/y de 0 a 100. Soporta scaleX/scaleY (0.2 a 2.0) y hold (pausa relativa).",
            items: {
              type: "object",
              required: ["x", "y"],
              properties: {
                x: { type: "number", minimum: 0, maximum: 100 },
                y: { type: "number", minimum: 0, maximum: 100 },
                turn: { type: "number", minimum: -360, maximum: 360 },
                size: { type: "number", minimum: 0.2, maximum: 1.5 },
                scaleX: { type: "number", minimum: 0.2, maximum: 2.0 },
                scaleY: { type: "number", minimum: 0.2, maximum: 2.0 },
                opacity: { type: "number", minimum: 0, maximum: 1 },
                hold: { type: "number", minimum: 0, maximum: 5 },
              },
            },
          },
        },
      },
    },
    food: choice(COOK_FOODS),
    tint: { type: "string", description: "Color #RRGGBB opcional para teñir food (ej. #fff6e4 almidón, #7a4b38 cacao, #c94932 páprika)." },
    covered: { type: "boolean", description: "Mostrar tapa sobre la olla en boil o simmer." },
    vessel: { ...choice(fields.vessel.unwrap().options), description: "Recipiente o equipo: bowl, pot, pan, tray, airfryer, oven o jar." },
    pace: choice(fields.pace.unwrap().options),
    hand: choice(fields.hand.unwrap().options),
    finish: choice(fields.finish.unwrap().options),
    fromFinish: { ...choice(fields.finish.unwrap().options), description: "Alias explícito del acabado inicial." },
    toFinish: { ...choice(fields.finish.unwrap().options), description: "Acabado final para interpolar durante seconds (ej. golden, melted, foamy, bubbling)." },
  },
  required: ["action"],
};

export const sceneInput = {
  ...shotInput,
  description: "Dirige el dibujo animado del paso. Una acción o una secuencia corta con then. Ejemplo: {\"action\":\"bake\",\"food\":\"pastry\",\"vessel\":\"oven\",\"finish\":\"plain\",\"toFinish\":\"golden\"}",
  properties: {
    ...shotInput.properties,
    then: { type: "array", maxItems: 3, items: shotInput, description: "Tomas siguientes en orden. El conjunto se repite sin avanzar la receta." },
  },
};

export function inspectCookSceneWarnings(scene: CookScene): string[] {
  const warnings: string[] = [];
  const shots = [scene, ...(scene.then ?? [])];
  shots.forEach((shot, idx) => {
    const label = idx === 0 ? "scene" : `then[${idx - 1}]`;
    if (shot.action === "preheat" && shot.food) {
      warnings.push(`${label}: preheat suele ir vacío (sin food) para mostrar el equipo calentándose.`);
    }
    if (shot.action !== "preheat" && shot.action !== "custom" && !shot.food) {
      warnings.push(`${label}: falta food para action="${shot.action}"; se usará un alimento por defecto.`);
    }
    const startFinish = shot.fromFinish ?? shot.finish;
    if (shot.toFinish && startFinish && shot.toFinish === startFinish) {
      warnings.push(`${label}: toFinish="${shot.toFinish}" coincide con el acabado inicial; no habrá transición.`);
    }
    if (["preheat", "bake", "airFry"].includes(shot.action) && shot.vessel && ["pot", "pan"].includes(shot.vessel)) {
      warnings.push(`${label}: vessel="${shot.vessel}" no coincide con action="${shot.action}".`);
    }
    if (["boil", "simmer", "sear", "saute", "flip"].includes(shot.action) && shot.vessel && ["oven", "airfryer"].includes(shot.vessel)) {
      warnings.push(`${label}: vessel="${shot.vessel}" no coincide con action="${shot.action}".`);
    }
    shot.layers?.forEach((layer, li) => {
      if (layer.motion && layer.frames?.length) {
        warnings.push(`${label}.layers[${li}]: tiene motion y frames; se usarán los frames manuales.`);
      }
    });
  });
  return warnings;
}

const examples = [
  {
    action: "preheat",
    vessel: "oven",
    seconds: 3,
    then: [{ action: "preheat", vessel: "airfryer", seconds: 3 }],
  },
  {
    action: "sift",
    food: "powder",
    tint: "#fff6e4",
    vessel: "bowl",
    seconds: 3,
    then: [{ action: "mix", food: "powder", tint: "#7a4b38", vessel: "bowl", seconds: 3 }],
  },
  {
    action: "press",
    food: "pastry",
    vessel: "tray",
    seconds: 3,
    layers: [{ object: "fork", motion: "press", anchor: "tray", dy: -4 }],
  },
  {
    action: "bake",
    food: "pastry",
    vessel: "oven",
    finish: "plain",
    toFinish: "golden",
    seconds: 4,
    then: [
      {
        action: "airFry",
        food: "potato",
        vessel: "airfryer",
        finish: "plain",
        toFinish: "golden",
        seconds: 4,
        layers: [{ object: "potato", motion: "shake", anchor: "airfryer", size: 0.7 }],
      },
    ],
  },
  {
    action: "custom",
    surface: "clear",
    seconds: 3,
    layers: [
      {
        object: "drawing",
        easing: "smooth",
        shapes: [
          { type: "ellipse", cx: 0, cy: 6, rx: 16, ry: 10, fill: "#f6d8a6", stroke: "#573748", width: 2 },
          { type: "circle", cx: 0, cy: -4, r: 6, fill: "#ea7650", stroke: "#573748", width: 1.5 },
          { type: "line", x1: -8, y1: 6, x2: 8, y2: 6, stroke: "#8a502d", width: 2 },
        ],
        frames: [
          { x: 50, y: 58, scaleX: 1, scaleY: 1, hold: 0.3 },
          { x: 50, y: 62, scaleX: 1.2, scaleY: 0.78, hold: 0.6 },
          { x: 50, y: 58, scaleX: 1, scaleY: 1 },
        ],
      },
    ],
  },
].map((scene) => cookSceneSchema.parse(scene));

const validation = z.object({ scene: cookSceneSchema.optional() }).strict();

export const cookAnimationTool: McpToolDef = {
  name: "laifos_cook_animation",
  title: "Diseñar animaciones de cocina",
  description: "Llama sin argumentos para ver la guía completa de cocina (alimentos, tint, preheat vacío, press, sift, crush, tray/airfryer/oven/jar, toFinish, motion+anchor y primitivas de drawing). Con scene valida tu JSON sin guardar y devuelve avisos si detecta incoherencias.",
  action: "read",
  entityType: "shopping_group",
  inputSchema: { type: "object", properties: { scene: sceneInput } },
  execute: async (_repo, raw) => {
    const { scene } = validation.parse(raw ?? {});
    if (scene) {
      const shots = [scene, ...(scene.then ?? [])];
      const warnings = inspectCookSceneWarnings(scene);
      return {
        valid: true,
        scene,
        loopSeconds: shots.reduce((sum, shot) => sum + (shot.seconds ?? 4), 0),
        ...(warnings.length ? { warnings } : {}),
        next: "Usa scene en steps al guardar o en patchSteps con el id de paso al actualizar en vivo.",
      };
    }
    return {
      actions: fields.action.options,
      foods: COOK_FOODS,
      objects: cookLayerObjectSchema.options,
      vessels: fields.vessel.unwrap().options,
      finishes: fields.finish.unwrap().options,
      motions: COOK_MOTIONS,
      anchors: COOK_ANCHORS,
      surfaceAnchors: COOK_SURFACE_ANCHORS,
      pace: fields.pace.unwrap().options,
      hand: fields.hand.unwrap().options,
      examples,
      guide: [
        "Una acción principal por toma. Nuevos alimentos: powder, butter, spices, pastry. Usa tint (#RRGGBB) en la toma o en layers para teñir preservando luces y sombras (ej. almidón #fff6e4, cacao #7a4b38, páprika #c94932).",
        "Nuevos equipos/recipientes en vessel: tray (bandeja con papel), airfryer (canasta con rejilla), oven (interior de horno), jar (frasco para reposar o enfriar).",
        "Nuevas acciones: preheat (deja food vacío en oven o airfryer), press (aplastar/marcar con squash & stretch; añade fork/hand en layers con motion press si quieres personalizar), sift (tamizar powder), crush (machacar en mortero).",
        "Transformación visual: usa finish (o fromFinish) + toFinish (plain, golden, melted, foamy, bubbling) para enseñar cómo cambia el paso durante seconds con micro-pausa al llegar a listo.",
        "Físicas sin adivinar píxeles: en layers puedes omitir frames usando motion (press, sprinkle, shake, rise, wobble, flip, stir) + anchor (board, bowl, pan, pot, tray, airfryer, oven, center) y dx/dy opcionales.",
        "Coordenadas de referencia (0..100) si usas frames manuales: board 50,75 | tray 50,73 | bowl 50,59 | pan 40,68 | pot 50,35 | airfryer 50,75 | oven 50,75 | center 50,50. Cada frame admite scaleX/scaleY (0.2..2.0) y hold (pausa relativa 0..5).",
        "En object drawing (coords -25..25) puedes usar primitivas simples type=circle (cx,cy,r), ellipse (cx,cy,rx,ry), rect (x,y,w,h,rx), line (x1,y1,x2,y2) o path (M L Q C Z). Utensilios nativos: hand, spoon, knife, fork, spatula, whisk.",
        "Para guardar usa laifos_shopping_groups (upsert o set_scene). Para limpiar usa clear_scene o clearScene en vivo. Nunca pongas texto dentro del dibujo ni uses seconds como temporizador real.",
      ],
    };
  },
};
