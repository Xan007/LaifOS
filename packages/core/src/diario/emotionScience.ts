function reference(authors:string, year:number, journal:string, id:string, finding:string) {
  return {authors,year,journal,id,finding};
}

export const SCIENCE_REFERENCES = {
  "lieberman-2007": reference("Lieberman et al.",2007,"Psychological Science","10.1111/j.1467-9280.2007.01916.x",
    "Al nombrar emociones ante imágenes se observó menor respuesta de la amígdala y mayor actividad prefrontal."),
  "kashdan-barrett-2015": reference("Kashdan, Barrett y McKnight",2015,"Current Directions in Psychological Science","10.1177/0963721414550708",
    "La revisión relaciona distinguir emociones cercanas con respuestas más flexibles ante el malestar."),
  "nummenmaa-2014": reference("Nummenmaa et al.",2014,"PNAS","10.1073/pnas.1321664111",
    "Al señalar sensaciones en siluetas aparecieron patrones de grupo. Cada persona puede sentirlos de otra manera."),
  "gross-1998": reference("Gross",1998,"Review of General Psychology","10.1037/1089-2680.2.3.271",
    "El modelo distingue elegir o cambiar la situación, dirigir la atención, reinterpretar y modular la respuesta."),
  "aldao-2010": reference("Aldao, Nolen-Hoeksema y Schweizer",2010,"Clinical Psychology Review","10.1016/j.cpr.2009.11.004",
    "En 114 estudios, dar vueltas a lo mismo, evitar y suprimir se asociaron con síntomas. La asociación no demuestra causalidad."),
  "kross-ayduk-2011": reference("Kross y Ayduk",2011,"Current Directions in Psychological Science","10.1177/0963721411408883",
    "Revisar una experiencia desde fuera puede facilitar la reflexión sin quedarse repitiendo la escena."),
  "balban-2023": reference("Balban et al.",2023,"Cell Reports Medicine","10.1016/j.xcrm.2022.100895",
    "El ensayo de cinco minutos diarios durante un mes encontró mejoras de ánimo y menor frecuencia respiratoria, especialmente con suspiros cíclicos."),
  "linehan-2015": reference("Linehan",2015,"Guilford Press","DBT Skills Training Manual, 2.ª ed.",
    "Manual clínico. Describe cómo revisar los hechos y elegir una acción distinta del impulso cuando conviene."),
  "sauer-zavala-2019": reference("Sauer-Zavala et al.",2019,"Behaviour Research and Therapy","10.1016/j.brat.2018.10.006",
    "En un estudio de laboratorio con 16 participantes, el resultado de actuar contra el impulso varió según la emoción."),
  "brackett-2019": reference("Brackett et al.",2019,"Educational Psychologist","10.1080/00461520.2019.1614447",
    "RULER propone reconocer, comprender, nombrar, expresar y regular emociones en la escuela. Incluye una pausa antes de actuar."),
};
export type RefId = keyof typeof SCIENCE_REFERENCES;

function tool(level:"cuerpo"|"mente"|"acción",title:string,howToDoIt:string,refId:RefId) {
  return {level,title,howToDoIt,refId};
}
const tools = {
  notice:tool("cuerpo","Nota tu cuerpo","¿Dónde lo sientes más?","nummenmaa-2014"),
  sigh:tool("cuerpo","Prueba un suspiro","Toma aire por la nariz, toma un poquito más y suéltalo despacio. Si te incomoda, para.","balban-2023"),
  name:tool("mente","Ponle nombre","Completa «Ahora siento…».","lieberman-2007"),
  compare:tool("mente","Busca la palabra","Prueba dos formas de decirlo. ¿Cuál te suena más tuya?","kashdan-barrett-2015"),
  step:tool("acción","Elige un paso","¿Qué cosa pequeña puedes hacer ahora?","aldao-2010"),
  pause:tool("acción","Déjalo en borrador","Antes de enviar el mensaje, léelo otra vez. ¿Dice lo que querías decir?","brackett-2019"),
  distance:tool("mente","Míralo desde fuera","¿Qué le dirías a un amigo si le pasara lo mismo?","kross-ayduk-2011"),
  check:tool("mente","Aclara qué pasó","¿Qué viste o escuchaste? ¿Qué estás dando por hecho?","linehan-2015"),
  contact:tool("acción","Escríbele a alguien","Si te apetece, prueba con un «¿tienes un rato?».","linehan-2015"),
  reduce:tool("acción","Deja algo para después","Silencia una alerta o aplaza una tarea que pueda esperar.","gross-1998"),
  keep:tool("acción","Guarda el momento","Escribe una cosa que quieras recordar.","gross-1998"),
  next:tool("acción","Resuelve una duda","¿Qué te falta saber para decidir?","aldao-2010"),
};
export const PERIOD_TOOLS = tools;
type Tool = keyof typeof tools;
function profile(whatItSignals:string,howToDistinguish:string,body:string,typicalUrge:string,a:Tool,b:Tool,c:Tool) {
  return {whatItSignals,howToDistinguish,bodySignals:body.split(", "),typicalUrge,evidenceTools:[tools[a],tools[b],tools[c]]};
}

// Illustrative prompts, not diagnostic criteria or individual predictions.
const profiles = new Map(Object.entries({
  enojo:profile("Quizá algo te pareció injusto o alguien se pasó de la raya.","¿Te molestó cómo te trataron o que algo no saliera como querías? Lo segundo se parece más a la frustración.","calor en la cara, mandíbula tensa, brazos rígidos","Contestar de golpe o subir el tono.","sigh","check","pause"),
  ansiedad:profile("Quizá te preocupa lo que podría pasar.","Con miedo, sueles saber qué te asusta. Con ansiedad, quizá sigues pensando «¿y si…?».","pecho apretado, estómago revuelto, manos inquietas","Repasar posibilidades o evitar lo que viene.","sigh","check","next"),
  frustracion:profile("Lo intentas y algo se te atraviesa.","Si te molesta más el trato que recibiste, puede ser enojo.","puños tensos, calor en la cara","Insistir de la misma manera o dejarlo de golpe.","sigh","distance","step"),
  agotamiento:profile("Hasta lo más sencillo puede costarte.","A veces el cansancio se pasa con una pausa. El agotamiento puede durar más.","piernas pesadas, párpados caídos","Dejar todo en pausa.","notice","name","reduce"),
  cansancio:profile("Quizá necesitas parar un rato.","Si te agobia tener tantas cosas a la vez, también puede ser saturación.","ojos pesados, espalda cargada","Buscar un descanso.","notice","compare","reduce"),
  confusion:profile("Algo de lo que pasó no te queda claro.","Con la duda sabes cuáles son las opciones, pero te cuesta elegir.","frente tensa, mirada fija","Volver a leer o pedir que lo expliquen.","notice","check","next"),
  soledad:profile("Tal vez extrañas a alguien o quieres sentirte más cerca de otra persona.","Puedes sentir soledad incluso con gente alrededor. ¿Qué compañía echas de menos?","sensación de vacío en el pecho, nudo en la garganta","Buscar contacto o encerrarte en ti.","notice","name","contact"),
  tristeza:profile("Quizá algo te dolió o te hace falta.","Si lo que más extrañas es tener a alguien cerca, también puede ser soledad.","garganta cerrada, pesadez en los hombros","Llorar o apartarte un rato.","notice","distance","contact"),
  gratitud:profile("Algo que recibiste te importa.","¿Qué hizo alguien por ti que quieras reconocer?","calor en el pecho, sonrisa","Dar las gracias","notice","name","keep"),
  duda:profile("Ves varias opciones y te cuesta elegir.","Si todavía no entiendes qué pasó, quizá sea confusión.","entrecejo tenso, manos inquietas","Volver a comparar las opciones.","notice","check","next"),
  alegria:profile("Algo te hizo sentir bien.","La satisfacción suele venir de cómo salió algo. La alegría puede aparecer en cualquier momento.","calor en el pecho, sonrisa fácil","Compartir lo que pasó.","notice","compare","keep"),
  calma:profile("Estás a gusto y sin prisa.","Si te sientes lejos de lo que pasa, quizá sea desconexión.","hombros sueltos, respiración cómoda","Quedarte un poco más así.","notice","name","keep"),
  aceptacion:profile("Puedes aceptar lo que pasó aunque no te guste.","Aceptar algo deja abierta la posibilidad de cambiarlo.","mandíbula suelta, hombros menos tensos","Dejar de discutir con lo ocurrido.","notice","name","step"),
  determinacion:profile("Ya decidiste qué quieres hacer.","Con esperanza, ves una posibilidad. Con determinación, decides intentarlo.","postura firme, energía en las piernas","Ponerte en marcha.","notice","compare","step"),
  satisfaccion:profile("Algo salió como querías.","¿Te alegra el resultado o te quita un peso de encima? Lo segundo puede ser alivio.","pecho ligero, cara relajada","Parar a mirar lo que hiciste.","notice","name","keep"),
  prudencia:profile("Prefieres pensarlo antes de actuar.","Con miedo, quieres ponerte a salvo. Con prudencia, quieres revisar algo primero.","movimientos más lentos, cuello algo tenso","Esperar y revisar un detalle.","notice","check","next"),
  alivio:profile("Una preocupación empieza a pesar menos.","El alivio se nota cuando algo deja de preocuparte. La calma puede estar ahí desde el principio.","aire que sale despacio, hombros que bajan","Soltar el esfuerzo que venías haciendo.","notice","compare","keep"),
  esperanza:profile("Ves posible algo que te importa.","Puedes sentir esperanza aunque todavía no haya pasado nada.","pecho ligero, postura más erguida","Imaginar cómo podría salir.","notice","name","step"),
  curiosidad:profile("Algo te llamó la atención y quieres saber más.","¿Te apetece descubrir algo o te preocupa no tener la respuesta?","mirada atenta, cuerpo inclinado hacia delante","Preguntar o probar algo.","notice","compare","next"),
  neutral:profile("Ahora mismo ninguna emoción destaca mucho.","Puedes seguir lo que pasa sin sentir nada muy intenso.","respiración regular, músculos en reposo","Seguir con lo que estabas haciendo.","notice","compare","keep"),
  desconexion:profile("Quizá sientes que estás en otro lado.","Con calma, estás a gusto. Con desconexión, puede costarte seguir lo que pasa.","movimientos lentos, pocas sensaciones claras","Funcionar en automático.","notice","name","reduce"),
  culpa:profile("Tal vez habrías querido actuar de otra manera.","La culpa tiene que ver con lo que hiciste. La vergüenza, con cómo te ves.","peso en el pecho, nudo en el estómago","Disculparte o repasar el momento.","notice","check","step"),
  miedo:profile("Algo te asusta. Si hay peligro, ponte a salvo.","El miedo suele tener un motivo concreto. La ansiedad puede traer muchos «¿y si…?».","latido rápido, piernas tensas","Alejarte o quedarte quieto.","notice","name","check"),
  saturacion:profile("Son demasiadas cosas a la vez.","¿Te falta energía o necesitas que baje el ruido? Lo primero puede ser agotamiento.","frente cargada, tensión en el cuello","Apagar el ruido o saltar de una cosa a otra.","sigh","name","reduce"),
}));

export function emotionScience(key:string) {
  return profiles.get(key) ?? profile("¿Qué significa para ti?","¿Qué otra palabra se le parece y qué cambia entre las dos?",
    "¿Dónde lo notas?","¿Qué te dan ganas de hacer?","notice","name","compare");
}
export type EmotionScience = ReturnType<typeof emotionScience>;
