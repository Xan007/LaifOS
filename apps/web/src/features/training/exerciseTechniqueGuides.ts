import type { CalisthenicsExercise } from '@laifos/core';
import { resolveKnowledgeExerciseId } from './discoveryCatalog';

export interface ExerciseTechniqueGuide {
  /** 3 concise execution steps aligned with the visual demonstration. */
  steps: readonly [string, string, string];
  /** Single key form cue or common error to avoid. */
  watchFor: string;
}

export const EXERCISE_TECHNIQUE_GUIDES: Readonly<Record<string, ExerciseTechniqueGuide>> = {
  // ── FLEXIONES (Empuje horizontal) ───────────────────────────────────────────
  'ex-wall-pushup': {
    steps: [
      'Coloca las manos en la pared a la altura del pecho y da un paso atrás para inclinar el cuerpo en línea recta.',
      'Flexiona los codos hacia atrás a unos 45° acercando el pecho hacia la pared sin doblar la cintura.',
      'Empuja la pared de vuelta hasta estirar los brazos manteniendo los hombros lejos de las orejas.',
    ],
    watchFor: 'No dejes caer la cadera hacia la pared ni encojas los hombros al empujar.',
  },
  'ex-incline-pushup': {
    steps: [
      'Apoya las manos en el borde de un banco o mesa firme y estira las piernas atrás formando una plancha recta.',
      'Baja el pecho de forma controlada hasta acercarlo al borde, con los codos apuntando en diagonal atrás.',
      'Empuja firme hasta extender los brazos manteniendo glúteos y abdomen activos.',
    ],
    watchFor: 'Evita abrir los codos en T a 90° o hundir la zona lumbar.',
  },
  'ex-knee-pushup': {
    steps: [
      'Apoya las rodillas en el suelo y adelanta la cadera hasta alinear rodillas, pelvis y hombros.',
      'Coloca las manos bajo los hombros y baja el pecho hacia el suelo llevando los codos ligeramente atrás.',
      'Empuja el suelo en bloque hasta extender los brazos sin quebrar la espalda baja.',
    ],
    watchFor: 'No dejes los glúteos atrás como mesa; el tronco y los muslos bajan juntos.',
  },
  'ex-pushup': {
    steps: [
      'Arranca en plancha alta con manos algo más anchas que los hombros, piernas rectas y abdomen firme.',
      'Desciende controlado manteniendo el cuerpo en bloque hasta que el pecho quede cerca del suelo.',
      'Empuja con fuerza hasta bloquear suave los codos sin perder la tensión del centro.',
    ],
    watchFor: 'Codos a unos 45° del tronco y pelvis neutra, sin arquear la lumbar al subir.',
  },
  'ex-diamond-pushup': {
    steps: [
      'Coloca las manos juntas justo debajo del pecho formando un diamante con pulgares e índices.',
      'Baja el esternón directo hacia las manos manteniendo los codos recogidos cerca de las costillas.',
      'Empuja arriba extendiendo los tríceps sin girar los hombros hacia adelante.',
    ],
    watchFor: 'Si sientes tirón en codos o muñecas, separa las manos dos dedos.',
  },
  'ex-decline-pushup': {
    steps: [
      'Apoya los pies en un banco estable y las manos en el suelo algo más anchas que los hombros.',
      'Mantén una línea recta desde los pies hasta la cabeza y baja el pecho entre las manos.',
      'Empuja firme hasta extender los brazos controlando que la cadera no se hunda.',
    ],
    watchFor: 'No eleves la cadera en pica; el cuerpo se mantiene recto como una tabla.',
  },
  'ex-archer-pushup': {
    steps: [
      'Abre las manos bastante más allá de los hombros con los dedos girados ligeramente hacia afuera.',
      'Desplaza el pecho hacia una mano doblando ese brazo con el antebrazo vertical mientras el otro queda estirado.',
      'Empuja desde el brazo flexionado para volver al centro y alterna hacia el otro lado.',
    ],
    watchFor: 'Mantén recto el brazo de apoyo sin rotar la cadera al bajar.',
  },
  'ex-pseudo-planche-pushup': {
    steps: [
      'Coloca las manos más atrás, cerca de las costillas, y gira los dedos ligeramente hacia afuera.',
      'Inclina todo el cuerpo adelante hasta que los hombros superen claramente la línea de las muñecas.',
      'Baja y sube manteniendo esa inclinación adelantada con abdomen y glúteos apretados.',
    ],
    watchFor: 'No pierdas el avance de hombros al subir; dosifica el ángulo según tus muñecas.',
  },

  // ── HOMBROS Y FONDOS (Empuje vertical) ──────────────────────────────────────
  'ex-bench-dip': {
    steps: [
      'Apoya las manos al borde de un banco detrás de ti con la espalda pegada al borde y talones al frente.',
      'Baja la cadera en vertical doblando los codos hacia atrás hasta un ángulo cómodo cerca de 90°.',
      'Empuja hacia arriba hasta estirar los brazos manteniendo los hombros bajos y abiertos.',
    ],
    watchFor: 'No adelantes mucho la cadera lejos del banco ni bajes si notas pellizco en el hombro.',
  },
  'ex-pike-pushup': {
    steps: [
      'Eleva la cadera formando una V invertida con piernas estiradas y manos firmes en el suelo.',
      'Baja llevando la coronilla hacia adelante por delante de las manos, formando un trípode.',
      'Empuja diagonalmente atrás hasta alinear de nuevo brazos y tronco arriba.',
    ],
    watchFor: 'La cabeza baja adelante de las manos, no entre ellas; codos apuntando atrás.',
  },
  'ex-parallel-dip': {
    steps: [
      'Sostente arriba en paralelas con brazos estirados, hombros hundidos y leve inclinación adelante.',
      'Baja despacio doblando los codos hacia atrás hasta que los hombros queden cerca de la altura de los codos.',
      'Empuja firme hacia abajo en las barras hasta recuperar el bloqueo arriba.',
    ],
    watchFor: 'Controla la bajada sin rebotar abajo ni encoger los hombros hacia las orejas.',
  },
  'ex-elevated-pike-pushup': {
    steps: [
      'Apoya los pies en un banco y acerca las manos para dejar la cadera alta y el torso casi vertical.',
      'Desciende lento llevando la cabeza ligeramente delante de la línea de las manos.',
      'Empuja en vertical hasta extender los brazos manteniendo el abdomen firme.',
    ],
    watchFor: 'Evita arquear la espalda baja; mantén las costillas recogidas.',
  },
  'ex-wall-handstand': {
    steps: [
      'Sube controlado con el pecho hacia la pared y manos firmes al ancho de los hombros.',
      'Empuja el suelo activamente con los hombros extendidos y mantén glúteos y abdomen firmes.',
      'Respira calmado mirando entre las manos y baja antes de perder control.',
    ],
    watchFor: 'No dejes que la zona lumbar se arquee en banana; alarga el cuerpo hacia arriba.',
  },

  // ── REMO (Tirón horizontal) ─────────────────────────────────────────────────
  'ex-band-row': {
    steps: [
      'Ancla la banda a la altura del pecho, sujétala con brazos estirados y adopta una postura estable.',
      'Junta primero las escápulas y tira llevando los codos hacia atrás pegados al costado.',
      'Sostén un instante atrás y vuelve despacio resistiendo la tensión de la banda.',
    ],
    watchFor: 'No tires encogiendo los hombros ni echando la espalda atrás con impulso.',
  },
  'ex-high-australian-row': {
    steps: [
      'Cuelga bajo una barra alta con brazos rectos, talones firmes y el cuerpo inclinado en bloque.',
      'Inicia retrayendo escápulas y acerca el pecho hacia la barra llevando los codos detrás de la espalda.',
      'Baja lento hasta estirar por completo los brazos sin dejar caer la cadera.',
    ],
    watchFor: 'Mantén una línea recta de tobillos a hombros durante toda la serie.',
  },
  'ex-australian-row': {
    steps: [
      'Colócate bajo una barra a la altura de la cintura con brazos extendidos y cuerpo recto más horizontal.',
      'Tira llevando el pecho directo hacia la barra con los codos pasando detrás de las costillas.',
      'Desciende controlado hasta la extensión completa de brazos sin soltar la tensión del tronco.',
    ],
    watchFor: 'Evita tirar solo con bíceps o llevar la barbilla adelante para alcanzar la barra.',
  },
  'ex-elevated-australian-row': {
    steps: [
      'Apoya los talones sobre un banco para quedar paralelo al suelo colgando bajo la barra.',
      'Aprieta glúteos y abdomen, luego rema llevando el pecho hacia la barra con codos atrás.',
      'Vuelve despacio hasta estirar los brazos manteniendo la horizontal del cuerpo.',
    ],
    watchFor: 'No balancees la cadera para subir; si pasa, baja los pies al suelo.',
  },
  'ex-archer-row': {
    steps: [
      'Toma un agarre amplio en la barra y alinea el cuerpo firme en diagonal con piernas rectas.',
      'Tira desplazando el pecho hacia una mano mientras el otro brazo se mantiene estirado asistiendo.',
      'Baja controlado al centro hasta extender ambos brazos y repite hacia el otro lado.',
    ],
    watchFor: 'No dobles el brazo auxiliar ni gires la pelvis hacia el lado que tira.',
  },

  // ── DOMINADAS (Tirón vertical) ──────────────────────────────────────────────
  'ex-dead-hang': {
    steps: [
      'Sujeta la barra al ancho de hombros con brazos completamente estirados y piernas rectas.',
      'Activa la espalda bajando los hombros lejos de las orejas sin doblar los codos.',
      'Sostén la posición respirando tranquilo y suéltate controlado al terminar.',
    ],
    watchFor: 'Mantén el abdomen suave pero activo para no columpiarte.',
  },
  'ex-scapular-pull': {
    steps: [
      'Cuelga con brazos estirados dejando que los hombros suban de forma natural cerca de las orejas.',
      'Sin flexionar los codos, tira de las escápulas hacia abajo y atrás elevando unos centímetros el pecho.',
      'Sostén un segundo arriba y regresa suave al colgado inicial.',
    ],
    watchFor: 'Los codos nunca se doblan; el movimiento nace solo en los hombros.',
  },
  'ex-assisted-pullup': {
    steps: [
      'Usa una barra baja o un banco estable debajo para apoyar suavemente los pies con rodillas dobladas.',
      'Tira hacia arriba usando las piernas solo lo justo para pasar la barbilla sobre la barra.',
      'Baja más despacio de lo que subiste quitando apoyo poco a poco con las piernas.',
    ],
    watchFor: 'Que la espalda haga el trabajo principal; evita impulsarte saltando.',
  },
  'ex-negative-pullup': {
    steps: [
      'Sube con ayuda de un banco hasta dejar la barbilla claramente por encima de la barra.',
      'Despega los pies, fija los hombros abajo y frena el descenso durante 3 a 5 segundos continuos.',
      'Llega hasta extender los brazos abajo antes de volver a subir desde el apoyo.',
    ],
    watchFor: 'Controla especialmente la mitad final de la bajada sin dejarte caer de golpe.',
  },
  'ex-chinup': {
    steps: [
      'Agarra la barra al ancho de hombros con las palmas mirando hacia ti y brazos estirados.',
      'Inicia bajando escápulas y tira llevando los codos hacia abajo cerca de las costillas.',
      'Sube hasta pasar la barbilla sobre la barra y baja lento hasta extender los brazos.',
    ],
    watchFor: 'Evita patear con las piernas o encoger los hombros al llegar arriba.',
  },
  'ex-pullup': {
    steps: [
      'Toma la barra algo más ancho que los hombros con palmas al frente y cuerpo largo y firme.',
      'Baja las escápulas y tira conduciendo los codos hacia abajo y atrás.',
      'Pasa la barbilla con claridad sobre la barra y desciende controlado hasta estirar los brazos.',
    ],
    watchFor: 'No estires el cuello hacia arriba para rozar la barra; sube el pecho.',
  },
  'ex-chest-to-bar': {
    steps: [
      'Parte de un colgado firme con agarre amplio y abdomen compacto.',
      'Tira con intención llevando los codos bien abajo y atrás para acercar la parte alta del pecho a la barra.',
      'Controla la bajada completa hasta volver a extender los brazos.',
    ],
    watchFor: 'Abre el pecho hacia la barra en la parte alta en lugar de redondear los hombros.',
  },

  // ── PIERNAS (Tren inferior) ─────────────────────────────────────────────────
  'ex-chair-squat': {
    steps: [
      'Colócate de pie delante de un banco o silla estable con pies al ancho de hombros.',
      'Lleva la cadera atrás y abajo con brazos al frente hasta tocar suavemente el asiento.',
      'Empuja con toda la planta del pie para ponerte de pie sin balancear el tronco.',
    ],
    watchFor: 'Solo roza la silla con control; no te dejes caer ni rebotes al sentarte.',
  },
  'ex-squat': {
    steps: [
      'Separa los pies al ancho de hombros con puntas ligeramente abiertas y talones bien apoyados.',
      'Baja doblando cadera y rodillas a la vez hasta una profundidad cómoda sin despegar talones.',
      'Empuja el suelo firme para subir manteniendo las rodillas alineadas con los pies.',
    ],
    watchFor: 'Evita que las rodillas se junten hacia adentro al empujar arriba.',
  },
  'ex-reverse-lunge': {
    steps: [
      'Desde de pie, da un paso largo hacia atrás apoyando la punta del pie trasero.',
      'Baja vertical flexionando ambas rodillas hasta acercar suavemente la rodilla trasera al suelo.',
      'Empuja con el talón delantero para volver arriba y alterna o completa tu lado.',
    ],
    watchFor: 'Mantén el tronco estable y la rodilla delantera alineada sobre el pie.',
  },
  'ex-bulgarian-split-squat': {
    steps: [
      'Apoya el empeine trasero sobre un banco bajo y adelanta el pie de apoyo hasta sentir equilibrio.',
      'Desciende casi en vertical dejando que la rodilla trasera baje hacia el suelo con control.',
      'Empuja fuerte con la pierna delantera hasta subir sin bloquear brusco la rodilla.',
    ],
    watchFor: 'Carga el peso en la pierna de adelante; el banco de atrás solo da estabilidad.',
  },
  'ex-shrimp-squat': {
    steps: [
      'Equilíbrate sobre una pierna y sujeta el empeine trasero con la mano de atrás, brazo libre al frente.',
      'Baja controlado doblando rodilla y cadera hasta rozar suavemente el suelo con la rodilla trasera.',
      'Empuja con el pie de apoyo para volver arriba sin soltar el pie trasero.',
    ],
    watchFor: 'Evita golpear la rodilla contra el suelo; usa un cojín o colchoneta si ayuda.',
  },
  'ex-assisted-pistol': {
    steps: [
      'Sujeta suavemente un marco o barra vertical al frente y extiende una pierna recta hacia adelante.',
      'Baja en una sola pierna manteniendo el talón apoyado y la pierna libre sin tocar el suelo.',
      'Sube empujando con la pierna de apoyo usando la mano solo como ayuda mínima.',
    ],
    watchFor: 'Mantén el talón delantero pegado al suelo durante toda la bajada.',
  },

  // ── GLÚTEOS Y GEMELOS (Cadena posterior) ────────────────────────────────────
  'ex-glute-bridge': {
    steps: [
      'Acuéstate boca arriba con rodillas flexionadas y talones cerca de los glúteos.',
      'Empuja con los talones elevando la cadera hasta alinear hombros, pelvis y rodillas en una recta.',
      'Pausa un segundo arriba apretando glúteos y baja lento vértebra a vértebra.',
    ],
    watchFor: 'Deja las espinillas casi verticales arriba y no hiperextiendas la lumbar.',
  },
  'ex-single-leg-bridge': {
    steps: [
      'Desde la posición de puente, estira una pierna en línea con el muslo contrario.',
      'Empuja con el talón apoyado hasta alinear hombros, cadera y rodilla manteniendo la pelvis nivelada.',
      'Baja controlado sin dejar caer el lado de la pierna elevada.',
    ],
    watchFor: 'Vigila que ambas caderas suban y bajen a la misma altura sin rotar.',
  },
  'ex-calf-raise': {
    steps: [
      'Apoya la parte delantera de los pies en un escalón y una mano en la pared para equilibrarte.',
      'Deja bajar los talones con control por debajo del borde sintiendo un estiramiento suave.',
      'Sube alto de puntillas con piernas rectas, haz una pausa breve arriba y baja lento.',
    ],
    watchFor: 'Evita rebotar abajo; la pausa arriba y la bajada lenta hacen la diferencia.',
  },

  // ── CORE Y CONTROL (Estabilidad del tronco) ─────────────────────────────────
  'ex-bird-dog': {
    steps: [
      'Colócate a cuatro apoyos con manos bajo hombros, rodillas bajo caderas y espalda neutra.',
      'Extiende despacio un brazo al frente y la pierna contraria atrás en línea horizontal.',
      'Sostén un segundo sin girar la pelvis, regresa al centro y cambia de lado.',
    ],
    watchFor: 'No subas la pierna más alto que la cadera para evitar arquear la lumbar.',
  },
  'ex-dead-bug': {
    steps: [
      'Acuéstate boca arriba, pega la zona lumbar al suelo y eleva brazos rectos y rodillas a 90°.',
      'Exhala lento mientras bajas un brazo atrás y extiendes la pierna contraria cerca del suelo.',
      'Vuelve al centro sin despegar la espalda baja y alterna con el otro lado.',
    ],
    watchFor: 'Si la lumbar se arquea, baja un poco menos la pierna.',
  },
  'ex-incline-plank': {
    steps: [
      'Apoya los antebrazos en un banco estable y estira las piernas atrás formando una línea recta.',
      'Empuja el banco con los antebrazos, aprieta glúteos y mantén pelvis y cuello neutros.',
      'Respira fluido sosteniendo la alineación sin hundir ni levantar la cadera.',
    ],
    watchFor: 'Si tiembla demasiado la lumbar, usa un apoyo un poco más alto.',
  },
  'ex-plank': {
    steps: [
      'Apoya los antebrazos en el suelo con los codos justo debajo de los hombros y piernas estiradas.',
      'Aprieta glúteos y abdomen llevando suavemente la pelvis a posición neutra.',
      'Mantén el cuerpo paralelo al suelo respirando sin contener el aire.',
    ],
    watchFor: 'Prioriza calidad sobre tiempo; corta la serie si la cadera empieza a caer.',
  },
  'ex-side-plank': {
    steps: [
      'Apóyate de costado sobre un antebrazo con el codo directo bajo el hombro y piernas rectas apiladas.',
      'Eleva la cadera formando una línea diagonal firme de cabeza a tobillos y apoya la mano libre en la cadera.',
      'Sostén respirando tranquilo sin hundir el hombro de apoyo y cambia de lado.',
    ],
    watchFor: 'Mantén cadera y hombros alineados de frente, sin girar el pecho hacia el suelo.',
  },
  'ex-hollow-hold': {
    steps: [
      'Acuéstate boca arriba y presiona la zona lumbar contra el suelo activando el abdomen.',
      'Despega hombros con brazos estirados atrás y eleva las piernas rectas formando una curva firme.',
      'Respira corto y controlado manteniendo la lumbar pegada al suelo todo el tiempo.',
    ],
    watchFor: 'Si aparece hueco bajo la espalda baja, sube un poco más las piernas o recoge rodillas.',
  },
  'ex-hanging-knee-raise': {
    steps: [
      'Cuelga estable de la barra con hombros firmes y cuerpo quieto sin balanceo.',
      'Sube las rodillas hacia el pecho enrollando suavemente la pelvis hacia arriba.',
      'Baja despacio hasta estirar las piernas frenando cualquier inercia.',
    ],
    watchFor: 'Controla la bajada para no columpiarte; importa más el giro de pelvis que la velocidad.',
  },
  'ex-tuck-lsit': {
    steps: [
      'Apoya las manos en paralelas o suelo con codos completamente estirados.',
      'Empuja hacia abajo hundiendo los hombros lejos de las orejas y despega la cadera.',
      'Recoge las rodillas cerca del pecho y sostén respirando tranquilo.',
    ],
    watchFor: 'Mantén los brazos bloqueados y los hombros empujando abajo en todo momento.',
  },
  'ex-hanging-leg-raise': {
    steps: [
      'Cuelga de la barra con hombros activos y piernas completamente rectas.',
      'Eleva las piernas estiradas al frente hasta la horizontal o más arriba enrollando la pelvis.',
      'Desciende lento y controlado sin dejarte balancear atrás.',
    ],
    watchFor: 'Si necesitas balanceo o doblar mucho las rodillas, trabaja un tiempo más con rodillas colgado.',
  },
  'ex-full-lsit': {
    steps: [
      'Apoya las manos en paralelas o suelo con brazos bloqueados y hombros empujando hacia abajo.',
      'Eleva la cadera y estira ambas piernas rectas al frente formando una escuadra a 90°.',
      'Aprieta cuádriceps y abdomen sosteniendo la postura sin encoger los hombros.',
    ],
    watchFor: 'Mantén las rodillas rectas aunque las piernas queden un poco por debajo de la horizontal al inicio.',
  },
};

/** Resolves the step-by-step technique guide for an exercise by ID, alias, or natural name. */
export function getExerciseTechnique(
  exercise: Pick<CalisthenicsExercise, 'id' | 'name' | 'alias'>,
): ExerciseTechniqueGuide | undefined {
  const knowledgeId = resolveKnowledgeExerciseId(exercise);
  return knowledgeId ? EXERCISE_TECHNIQUE_GUIDES[knowledgeId] : undefined;
}
