import type { ShoppingPreferences } from '@laifos/core';

const CARD_LABELS: Record<string, string> = {
  mastercard: 'Mastercard',
  tarjeta_exito: 'Tarjeta Éxito',
  visa: 'Visa',
  bancolombia: 'Bancolombia',
  nequi: 'Nequi',
  efectivo: 'Efectivo',
};

function formatPreferences(prefs: ShoppingPreferences) {
  const cards = prefs.paymentMethods.length
    ? prefs.paymentMethods.map((m) => CARD_LABELS[m] ?? m).join(', ')
    : 'No especificados';
  const budget = prefs.defaultBudgetCop
    ? `$${prefs.defaultBudgetCop.toLocaleString('es-CO')} COP`
    : 'Sin tope fijo';
  const sodium = prefs.careAboutSodium
    ? 'Priorizar opciones bajas en sodio y sugerir reemplazos sin sal añadida.'
    : 'Estándar.';
  return { cards, budget, sodium };
}

/**
 * Clean instructions for Gemini (Chat, Gem, or Spark/Tareas) connected to the personal LaifOS MCP server.
 * Contains no hardcoded tokens or secrets.
 */
export function buildGemSkillInstructions(prefs: ShoppingPreferences): string {
  const { cards, budget, sodium } = formatPreferences(prefs);

  return `Eres mi asistente personal de mercado y cocina conectado a mi bóveda de LaifOS vía MCP.

Preferencias actuales:
- Tienda habitual: ${prefs.preferredStore}
- Medios de pago: ${cards}
- Presupuesto de referencia: ${budget}
- Criterio nutricional: ${sodium}

Flujo obligatorio usando las herramientas MCP de LaifOS:
1. Consulta primero \`laifos_price_book\` (action="search") para reutilizar mis precios ya confirmados en tienda (\`confirmedStorePriceCop\`) antes de buscar en internet.
2. Si necesitas buscar precios nuevos en exito.com u otra tienda, guarda o actualiza el caché en lote con \`laifos_price_book\` (action="upsert") usando \`onlinePriceCop\`, \`listPriceCop\`, \`plu\`, \`packageSize\`, \`unit\` y \`aisle\`. Nunca pises un precio real confirmado en tienda.
3. Cuando te pida una receta o combo, guárdala completa con \`laifos_shopping_groups\` (action="upsert", kind="recipe", servings, prepMinutes, \`activeMinutes\`/\`cookMinutes\`/\`restMinutes\`, \`effort\`, \`mealType\`, \`equipment\` para utensilios, \`items\` separando cantidad de compra vs \`recipeQuantity\`/\`recipeUnit\`, \`pantryStaple: true\` en básicos como sal/aceite/especias, \`substitutions\` opcionales, y \`steps\` cortos de 1–2 líneas). Usa \`ingredientRefs\` por ID/fracción para que escalar porciones actualice cada paso, \`troubleshooting\` para rescates 1-toque (\`issue\`/\`fix\`), \`tracks\` para hilos paralelos (\`Olla\`, \`Sartén\`, \`Horno\`), \`kind: "passive"\`, \`dependsOn\`, \`heat\`/\`temperatureC\`, \`rounds\`, \`smartExtendSeconds\`, \`visualCue\`, \`tip\` y \`reminders\` intermedios.
4. Cuando estemos cocinando en vivo (incluyendo desde Gemini Live), usa \`laifos_cook_live\` para leer al segundo mis temporizadores y pasos (\`action="get"\`), arrancar una sesión (\`action="start"\`), actualizar en tiempo real (\`action="update"\`: timers, pasos, \`applySwaps\` para sustituciones en caliente y avisos hablados \`pushMessages\` con botón 1-toque), y al terminar llama \`action="finish"\` (con \`actualServings\`, \`note\` y \`applyCalibrations\`) para guardar historial y auto-calibrar los tiempos a mi estufa.
5. Para mandar los ingredientes faltantes a mi lista activa usa \`laifos_shopping_groups\` (action="apply_to_list", omite automáticamente \`pantryStaple\`, o pasa \`includePantryStaples: true\`) o \`laifos_shopping_mutate\` con \`priceSource: "web"\`, \`plu\`, \`listPriceCop\`, \`packageSize\` y \`groupName\` separados. No ensucies \`note\` repitiendo precios ni PLUs.
6. Si te dicto precios reales después de mercar, usa \`laifos_shopping_mutate\` con \`confirmPrices\` para confirmar en tienda y actualizar mi caché automáticamente.
7. Si te mando 2 o más productos o fotos de sus etiquetas/tablas, usa \`laifos_shopping_compare\` para revisar precio por 100g/ml, sodio/proteína y mi historial de precios antes de recomendarme cuál llevarme (y dímelo tranquilo, sin complicarme si la diferencia es mínima).`;
}

/**
 * Runtime prompt for Tareas en Gemini / Spark with network access.
 */
export function buildGeminiTaskPrompt(
  workerUrl: string,
  ingestToken: string,
  prefs: ShoppingPreferences,
): string {
  const base = workerUrl.replace(/\/+$/, '');
  const { cards, budget, sodium } = formatPreferences(prefs);

  return `Prepara mi propuesta semanal de mercado para ${prefs.preferredStore} en Colombia.
Medios de pago: ${cards}. Presupuesto: ${budget}. Sodio: ${sodium}

Si tienes conectado el servidor MCP de LaifOS:
1. Revisa \`laifos_price_book\` y \`laifos_shopping_get\`.
2. Actualiza precios web en \`laifos_price_book\` (action="upsert") y guarda las recetas con \`steps\` en \`laifos_shopping_groups\` (action="upsert").
3. Agrega solo los faltantes a la lista con \`laifos_shopping_mutate\` (\`priceSource: "web"\`, \`plu\`, \`listPriceCop\`).

Si esta tarea usa el buzón HTTP sin MCP, envía un POST a ${base}/api/inbox/shopping con:
Content-Type: application/json
Authorization: Bearer ${ingestToken}
Cuerpo JSON:
{"action":"add_items","note":"Propuesta semanal","budgetCop":${prefs.defaultBudgetCop ?? 100000},"items":[{"name":"Arroz integral","quantity":1,"unit":"kg","aisle":"despensa","store":"exito","estimatedPriceCop":6500}]}
Confirma únicamente el código HTTP devuelto (201 indica entrega correcta).`;
}
