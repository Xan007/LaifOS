import type { McpToolDef } from "./tools.ts";
import { z } from "zod";
import { cookLayerSchema, cookShotSchema, cookSceneSchema } from "@laifos/core";

const fields = cookShotSchema.shape;
const choice = (options: readonly string[]) => ({ type: "string", enum: [...options] });

const shotInput = {
  type: "object",
  description: "Ilustración animada sin texto. Una acción principal por paso. Elige el alimento que se ve y el resultado visible. Ejemplo para dorar pollo: action=sear, food=chicken, finish=golden. Omite campos opcionales si no aplican. Conserva cantidades y tiempos en el paso.",
  properties: {
    action: choice(fields.action.options),
    seconds: { type: "number", minimum: 2, maximum: 12, description: "Duración visual de la toma, por defecto 4 s. No cambia los temporizadores." },
    surface: { ...choice(fields.surface.unwrap().options), description: "En custom usa clear para un lienzo vacío o board para la tabla." },
    layers: {
      type: "array", maxItems: 8,
      description: "Objetos simultáneos de atrás hacia delante. En custom incluye al menos una capa y elige la superficie. En otras acciones, añade detalles solo si hacen falta.",
      items: {
        type: "object", required: ["object", "frames"],
        properties: {
          object: choice(cookLayerSchema.shape.object.options),
          easing: choice(['linear', 'smooth', 'snap']),
          shapes: {
            type: "array", minItems: 1, maxItems: 12,
            description: "Solo para object=drawing. Dibuja libremente con trazos absolutos M L Q C Z, centro local 0 0 y coordenadas entre -25 y 25. Colores #RRGGBB.",
            items: { type: "object", required: ["path", "fill"], properties: {
              path: { type: "string", description: "Hasta 384 caracteres." }, fill: { type: "string" },
              stroke: { type: "string" }, width: { type: "number", minimum: .2, maximum: 5 },
            } },
          },
          frames: {
            type: "array", minItems: 1, maxItems: 8,
            description: "Posiciones a intervalos iguales durante la toma. x de izquierda a derecha, y de arriba abajo, 0 a 100. Una posición queda fija. Para cerrar el bucle repite la primera al final. turn en grados, size escala y opacity de 0 a 1.",
            items: {
              type: "object", required: ["x", "y"],
              properties: {
                x: { type: "number", minimum: 0, maximum: 100 },
                y: { type: "number", minimum: 0, maximum: 100 },
                turn: { type: "number", minimum: -360, maximum: 360 },
                size: { type: "number", minimum: 0.2, maximum: 1.5 },
                opacity: { type: "number", minimum: 0, maximum: 1 },
              },
            },
          },
        },
      },
    },
    food: choice(fields.food.unwrap().options),
    covered: { type: "boolean", description: "Mostrar tapa sobre la olla en boil o simmer." },
    vessel: { ...choice(fields.vessel.unwrap().options), description: "Para mix, whisk, pour y season. Usa el recipiente del paso." },
    pace: choice(fields.pace.unwrap().options),
    hand: choice(fields.hand.unwrap().options),
    finish: choice(fields.finish.unwrap().options),
  },
  required: ["action"],
};

export const sceneInput = {
  ...shotInput,
  description: "Dirige el dibujo animado del paso. Usa una acción o una secuencia corta con then. Puedes crear trayectorias libres con layers. Ejemplo: {\"action\":\"pour\",\"food\":\"milk\",\"then\":[{\"action\":\"whisk\",\"seconds\":3}]}",
  properties: {
    ...shotInput.properties,
    then: { type: "array", maxItems: 3, items: shotInput, description: "Tomas siguientes en orden. El conjunto se repite sin avanzar la receta." },
  },
};

const examples = [
  {"action":"custom","surface":"clear","seconds":3,"layers":[{"object":"drawing","easing":"smooth","shapes":[{"path":"M -20 -8 C -20 -25 20 -25 20 -8 Q 19 7 0 23 Q -19 7 -20 -8 Z","fill":"#f45464"},{"path":"M -15 -17 L -4 -17 L 3 -25 L 5 -18 L 17 -17 L 6 -13 L 2 -8 L -3 -14 Z","fill":"#78b95a"},{"path":"M -10 -6 L -10 -4 M 1 1 L 1 3 M 9 -7 L 9 -5 M -4 8 L -4 10","fill":"none","stroke":"#ffe5a0","width":2.5}],"frames":[{"x":50,"y":30,"turn":-18},{"x":50,"y":55,"turn":16,"size":1.45},{"x":50,"y":30,"turn":-18}]}]},
  { action: "boil", food: "water", covered: true, pace: "brisk" },
  {
    action: "pour", food: "milk", vessel: "pan", seconds: 3,
    then: [
      { action: "mix", food: "milk", vessel: "pan", pace: "gentle" },
      { action: "simmer", food: "sauce", seconds: 3 },
    ],
  },
  {
    action: "custom", seconds: 3,
    layers: [
      { object: "dough", frames: [
        { x: 50, y: 76, size: 1.4 }, { x: 50, y: 84, size: 1.25 }, { x: 50, y: 76, size: 1.4 },
      ] },
      { object: "hand", frames: [
        { x: 59, y: 0, turn: -15 }, { x: 55, y: 47 }, { x: 59, y: 0, turn: -15 },
      ] },
    ],
  },
].map(scene => cookSceneSchema.parse(scene));

const validation = z.object({ scene: cookSceneSchema.optional() }).strict();

export const cookAnimationTool: McpToolDef = {
  name: "laifos_cook_animation",
  title: "Diseñar animaciones de cocina",
  description: "Llama sin argumentos para aprender a dibujar objetos nuevos con trazos, animar y limpiar escenas de cocina. Con scene valida tu JSON sin guardar ni iniciar una receta. Luego usa laifos_shopping_groups o laifos_cook_live con el objeto validado.",
  action: "read",
  entityType: "shopping_group",
  inputSchema: { type: "object", properties: { scene: sceneInput } },
  execute: async (_repo, raw) => {
    const { scene } = validation.parse(raw ?? {});
    if (scene) {
      const shots = [scene, ...(scene.then ?? [])];
      return {
        valid: true, scene, loopSeconds: shots.reduce((sum, shot) => sum + (shot.seconds ?? 4), 0),
        next: "Usa scene en steps al guardar o en patchSteps con el id de paso al actualizar en vivo.",
      };
    }
    return {
      actions: fields.action.options,
      objects: cookLayerSchema.shape.object.options,
      vessels: fields.vessel.unwrap().options,
      finishes: fields.finish.unwrap().options,
      pace: fields.pace.unwrap().options,
      hand: fields.hand.unwrap().options,
      examples,
      guide: [
        "Anima una técnica por toma. Para una receta usa laifos_shopping_groups con action upsert, kind recipe y scene en cada paso.",
        "La primera toma puede incluir then con hasta tres tomas más. Cada una es independiente. Mantén el recipiente y la mano si siguen en el mismo sitio.",
        "seconds dura de 2 a 12 segundos por toma. Nunca uses este tiempo para calcular la cocción real.",
        "Con custom elige entre una tabla y un lienzo vacío. Añade entre 1 y 8 capas en layers o usa capas sobre una acción existente. La última queda delante.",
        "Inventa objetos con object drawing y shapes. surface clear permite dibujar toda la escena. Cada trazo usa M x y, L x y, Q cx cy x y, C ax ay bx by x y o Z. Repite cada comando. fill acepta none o #RRGGBB. stroke es opcional. Anima cada parte en su propia capa con easing smooth, snap o linear.",
        "Para guardar solo el dibujo usa laifos_shopping_groups con action set_scene, groupId, stepId y scene. Para limpiar usa clear_scene con ambos ids, o con groupId y allSteps true si se pidió toda la receta. En vivo usa patchSteps con id y clearScene true.",
        "Cada objeto admite de 1 a 8 frames equidistantes. x e y van de 0 a 100 en el área segura. El centro es 50,50 y la superficie de la tabla está cerca de 50,75.",
        "turn va de -360 a 360 grados, size de 0.2 a 1.5 y opacity de 0 a 1. Un frame queda fijo. hand left refleja toda la escena.",
        "Conserva instrucciones, cantidades y tiempos en los campos de receta. El dibujo no contiene texto.",
      ],
    };
  },
};
