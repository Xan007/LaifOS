import { JournalTemplate, JournalEntry } from '../types';

export const GENERIC_LIMITS = ['No exigirme todo en un solo día', 'Soltar la culpa si hoy fue poco'] as const;

export { DEFAULT_EMOTIONS } from '../emotions';

export const DEFAULT_TEMPLATES: JournalTemplate[] = [
  {
    id: 'libre',
    name: 'Escritura libre',
    shortLabel: 'Libre',
    questions: [],
    builtin: true,
  },
  {
    id: 'diario',
    name: 'Diario del día',
    shortLabel: 'Diario',
    questions: ['¿Qué pasó hoy?', '¿Cómo me sentí?'],
    builtin: true,
  },
  {
    id: 'ansiedad',
    name: 'Episodio de ansiedad',
    shortLabel: 'Ansiedad',
    questions: ['¿Qué sentí?', '¿Qué hice para calmarme?', '¿Cómo me sentí después?'],
    builtin: true,
  },
  {
    id: 'reflexion',
    name: 'Reflexión corta',
    shortLabel: 'Reflexión',
    questions: ['Qué traigo en la cabeza', 'Un paso pequeño'],
    builtin: true,
  },
];

export const INITIAL_ENTRIES: JournalEntry[] = [
  {
    id: 'e-1',
    title: 'Viernes sin apuro',
    date: '2026-12-18',
    createdAt: '2026-12-18T21:40:00Z',
    updatedAt: '2026-12-18T21:40:00Z',
    coverUrl: '/covers/rainy-dusk.jpg',
    coverLabel: 'Lluvia tenue',
    stickerUrl: '/stickers/warm-mug.jpg',
    stickerLabel: 'Taza tibia',
    templateId: 'diario',
    emotions: ['cansado', 'tranquilo'],
    emotionCheckIns: [
      {
        emotion: 'Cansancio',
        signals: ['Pesadez'],
        note: 'Semana larga pero manejable',
        triggerTags: ['Estudio / trabajo', 'Dormí mal'],
        helpedBy: ['Descansar', 'Bajar exigencia'],
        helpedNote: 'Dejé el resto para el lunes',
        confirmedAt: '2026-12-18T21:42:00Z',
      },
      {
        emotion: 'Calma',
        signals: ['Hombros sueltos', 'Sin ruido'],
        triggerTags: ['Entorno / ruido'],
        helpedBy: ['Música'],
        confirmedAt: '2026-12-18T21:43:00Z',
      },
    ],
    forReread: true,
    concepts: ['descanso', 'semana', 'trabajo', 'lluvia', 'casa', 'pausa', 'agotamiento', 'orden'],
    contentHtml:
      '<h2>¿Qué pasó hoy?</h2><p>Terminé los pendientes básicos antes de las cinco y dejé el resto para la próxima semana. Afuera llovió casi toda la tarde, así que me preparé algo caliente y bajé el ritmo.</p><h2>¿Cómo me sentí?</h2><p>Con el cuerpo pesado pero la cabeza bastante más quieta que el miércoles. Me sirvió recordar que no hace falta resolver toda la lista antes del lunes.</p>',
    aiOpinion: {
      summary:
        'Se nota un cierre consciente: pudiste distinguir lo básico de lo que puede esperar y darte una pausa real cuando el cuerpo pidió bajar el ritmo. Eso encaja bien con no exigirte todo en un solo día.',
      questions: [
        '¿Qué pequeño gesto de hoy te ayudó a notar que ya era suficiente?',
        '¿Hay algo de la próxima semana que puedas dejar deliberadamente liviano?',
      ],
      includedLimits: true,
      generatedAt: '2026-12-18T21:45:00Z',
    },
  },
  {
    id: 'e-2',
    title: 'Ruido antes de dormir',
    date: '2026-12-16',
    createdAt: '2026-12-16T23:15:00Z',
    updatedAt: '2026-12-16T23:15:00Z',
    coverUrl: '/covers/twilight-window.jpg',
    coverLabel: 'Ventana al atardecer',
    stickerUrl: '/stickers/calm-moon.jpg',
    stickerLabel: 'Luna en calma',
    templateId: 'ansiedad',
    emotions: ['ansioso', 'cansado'],
    emotionCheckIns: [
      {
        emotion: 'Ansiedad',
        signals: ['Pecho tenso', 'Mente rápida'],
        note: 'No podía apagar la cabeza',
        triggerTags: ['Dormí mal', 'Redes / cel'],
        helpedBy: ['Descansar', 'Escribir'],
        helpedNote: 'Dejar el cel fuera del cuarto',
        confirmedAt: '2026-12-16T23:18:00Z',
      },
      {
        emotion: 'Cansancio',
        signals: ['Pesadez', 'Sueño'],
        triggerTags: ['Dormí mal'],
        helpedBy: ['Descansar'],
        confirmedAt: '2026-12-16T23:19:00Z',
      },
    ],
    forReread: false,
    concepts: ['ansiedad', 'pecho', 'respirar', 'dormir', 'insomnio', 'mente', 'estrés', 'calma'],
    contentHtml:
      '<h2>¿Qué sentí?</h2><p>Mucha presión en el pecho y pensamientos saltando de un tema a otro justo cuando apagué la luz.</p><h2>¿Qué hice para calmarme?</h2><p>Dejé el teléfono lejos de la cama, abrí un poco la ventana y conté respiraciones lentas hasta bajar la velocidad.</p><h2>¿Cómo me sentí después?</h2><p>No desapareció del todo, pero dejó de sentirse urgente. Con eso me alcanzó para poder descansar un rato.</p>',
  },
  {
    id: 'e-3',
    title: 'Café junto a la ventana',
    date: '2026-12-14',
    createdAt: '2026-12-14T09:20:00Z',
    updatedAt: '2026-12-14T09:20:00Z',
    coverUrl: '/covers/linen-morning.jpg',
    coverLabel: 'Mañana de lino',
    stickerUrl: '/stickers/potted-plant.jpg',
    stickerLabel: 'Planta tranquila',
    templateId: 'libre',
    emotions: ['tranquilo'],
    emotionCheckIns: [
      {
        emotion: 'Calma',
        signals: ['Hombros sueltos', 'Liviano'],
        triggerTags: ['Sin motivo claro'],
        helpedBy: ['Estar solo'],
        helpedNote: 'Diez minutos de silencio con café',
        confirmedAt: '2026-12-14T09:22:00Z',
      },
    ],
    forReread: true,
    concepts: ['mañana', 'luz', 'sol', 'café', 'silencio', 'bienestar', 'claridad', 'paz'],
    contentHtml:
      '<p>Hoy entraba una luz muy suave por la cortina y me quedé diez minutos sin mirar ninguna pantalla.</p><p>A veces me olvido de lo mucho que cambia el humor cuando el día empieza en silencio en vez de abrir notificaciones de golpe.</p>',
  },
  {
    id: 'e-4',
    title: 'Tarde un poco gris',
    date: '2026-12-11',
    createdAt: '2026-12-11T18:05:00Z',
    updatedAt: '2026-12-11T18:05:00Z',
    stickerUrl: '/stickers/rain-cloud.jpg',
    stickerLabel: 'Nube suave',
    templateId: 'libre',
    emotions: ['triste', 'neutral'],
    emotionCheckIns: [
      {
        emotion: 'Tristeza',
        signals: ['Pesadez', 'Aislarme'],
        note: 'Tarde plana sin motivo exacto',
        triggerTags: ['Sin motivo claro'],
        helpedBy: ['Caminar'],
        helpedNote: 'Veinte minutos cerca del parque',
        confirmedAt: '2026-12-11T18:08:00Z',
      },
      {
        emotion: 'Neutral',
        signals: ['Estable'],
        triggerTags: ['Entorno / ruido'],
        confirmedAt: '2026-12-11T18:09:00Z',
      },
    ],
    forReread: false,
    concepts: ['tristeza', 'soledad', 'apatía', 'energia', 'caminar', 'lluvia', 'paciencia'],
    contentHtml:
      '<p>No pasó nada grave en particular, simplemente una sensación plana durante casi toda la tarde.</p><p>Caminé veinte minutos cerca del parque y aunque no se fue por completo, al volver no me pesaba tanto estar en casa.</p>',
  },
  {
    id: 'e-5',
    title: 'Discusión corta y resaca mental',
    date: '2026-12-09',
    createdAt: '2026-12-09T20:10:00Z',
    updatedAt: '2026-12-09T20:10:00Z',
    templateId: 'reflexion',
    emotions: ['enojo', 'ansioso'],
    emotionCheckIns: [
      {
        emotion: 'Enojo',
        signals: ['Tensión', 'Mandíbula'],
        note: 'Respuesta brusca en reunión',
        triggerTags: ['Vínculos', 'Estudio / trabajo'],
        helpedBy: ['Escribir', 'Estar solo'],
        confirmedAt: '2026-12-09T20:14:00Z',
      },
      {
        emotion: 'Ansiedad',
        signals: ['Mente rápida', 'Pecho tenso'],
        triggerTags: ['Exigirme de más', 'Vínculos'],
        helpedBy: ['Bajar exigencia'],
        confirmedAt: '2026-12-09T20:15:00Z',
      },
    ],
    forReread: false,
    concepts: ['enojo', 'frustración', 'límites', 'conversación', 'molestia', 'trabajo', 'distancia'],
    contentHtml:
      '<h2>Qué traigo en la cabeza</h2><p>Me quedé dándole vueltas a una respuesta brusca en una reunión. Quise contestar rápido, pero sabía que iba a salir mal.</p><h2>Un paso pequeño</h2><p>Mañana aclaro el punto en un mensaje corto y sin ponerme a la defensiva.</p>',
  },
  {
    id: 'e-6',
    title: 'Nota rápida de domingo',
    date: '2026-12-06',
    createdAt: '2026-12-06T16:30:00Z',
    updatedAt: '2026-12-06T16:30:00Z',
    coverUrl: '/covers/eucalyptus-cup.jpg',
    coverLabel: 'Taza y eucalipto',
    templateId: 'diario',
    emotions: ['neutral', 'tranquilo'],
    emotionCheckIns: [
      {
        emotion: 'Calma',
        signals: ['Hombros sueltos'],
        triggerTags: ['Entorno / ruido'],
        helpedBy: ['Música', 'Bajar exigencia'],
        confirmedAt: '2026-12-06T16:33:00Z',
      },
    ],
    forReread: false,
    concepts: ['domingo', 'cocina', 'orden', 'descanso', 'rutina', 'simple', 'calma'],
    contentHtml:
      '<h2>¿Qué pasó hoy?</h2><p>Comida casera sencilla, música bajita y dejar la ropa lista para el lunes sin apuros.</p><h2>¿Cómo me sentí?</h2><p>Normal y estable. No todos los días tienen que ser memorables para estar bien.</p>',
  },
];
