import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { createOptionalStarterLibrary } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { timing } from '../../lib/motion';
import { MusclePickerMap } from './MusclePickerMap';
import type { TrainingAiContext } from './types';

const lessons = [
  {
    title: 'Tu primera sesión',
    fact: 'Calienta 3 o 4 minutos moviendo articulaciones. Empieza con 2 o 3 ejercicios básicos y 1 a 2 series cómodas, terminando con margen para 2 o 3 repeticiones más.',
    example: 'No hace falta agotarte para que cuente. La técnica tranquila vale más que el volumen.',
    source: 'OMS (Guías de actividad física 2020). NHS, Strength exercises.',
  },
  {
    title: 'Progresar sin lesionarte',
    fact: 'Cambia una sola cosa cada vez: primero técnica limpia, luego repeticiones y por último una variante más exigente. Dejar 1 o 2 repeticiones en reserva construye fuerza con menos desgaste.',
    example: 'Si pierdes control o postura, vuelve un paso atrás en la progresión sin problema.',
    source: 'ACSM Resistance Training Guidelines. Mayo Clinic, Weight training.',
  },
  {
    title: 'Fatiga normal y dolor',
    fact: 'El cansancio muscular o las agujetas suaves al día siguiente son normales. El dolor punzante, agudo o en una articulación es señal clara para parar o bajar la exigencia.',
    example: 'Si una molestia persiste varios días, consulta a un profesional de salud.',
    source: 'Mayo Clinic, Weight training. NHS, Strength exercises.',
  },
  {
    title: 'Comer, dormir y descansar',
    fact: 'Tu cuerpo se adapta cuando descansas, no mientras entrenas. Dormir bien, hidratarte y comer comida real con proteína y energía suficiente cubre lo esencial.',
    example: 'Deja descansar los músculos trabajados. Si hoy no entrenas, no tienes que compensar mañana.',
    source: 'OMS, Alimentación saludable. ACSM.',
  },
] as const;

const examples = createOptionalStarterLibrary().exercises;
const patterns = [
  ['Empuje', 'ex-incline-pushup'], ['Tirón', 'ex-australian-row'], ['Piernas', 'ex-squat'], ['Core', 'ex-plank'],
] as const;

function PatternDemo({ bodyModel }: { bodyModel?: 'male' | 'female' }) {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  const exercise = examples.find((ex) => ex.id === patterns[index]?.[1]);
  if (!exercise) return null;
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Movimiento" className="grid grid-cols-4 rounded-full bg-[var(--bg-inset)] p-1">
        {patterns.map(([label], i) => (
          <button key={label} type="button" aria-pressed={index === i} onClick={() => setIndex(i)}
            className="rounded-full text-xs font-medium aria-pressed:bg-[var(--bg-elevated)]">{label}</button>
        ))}
      </div>
      <MusclePickerMap key={exercise.id} compact readOnly bodyModel={bodyModel}
        primaryMuscles={exercise.primaryMuscles} secondaryMuscles={exercise.secondaryMuscles} />
      <motion.p aria-live="polite" key={index} initial={reduced ? false : { y: 4, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }} transition={timing.quick}>
        <strong>{exercise.name}</strong>. {exercise.cue}
      </motion.p>
    </div>
  );
}

function ExplainLesson({ ai, text }: { ai: TrainingAiContext; text: string }) {
  const request = useRef<AbortController | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  const explain = async () => {
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const result = await ai.runChat({
        systemPrompt: 'Explica en español sencillo solo el fragmento dado. Usa un ejemplo breve. Máximo 60 palabras. Sin consejos clínicos, dietas, dosis ni referencias inventadas.',
        messages: [{ role: 'user', content: text }], signal: controller.signal,
      });
      if (!controller.signal.aborted) setAnswer(result.content.trim());
    } catch {
      if (!controller.signal.aborted) setAnswer('No se pudo generar la explicación. Puedes seguir leyendo la guía.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  return (
    <div className="border-t border-[var(--line)] pt-2">
      <Button type="button" variant="quiet" className="h-auto min-h-11 max-w-full whitespace-normal py-2" disabled={loading} onClick={() => void explain()}>
        {loading ? 'Preparando…' : 'Explicar el primer párrafo con IA'}
      </Button>
      <ProviderInfo route={ai.modelSummary} />
      {answer && <p role="status" className="mt-2 text-sm"><strong>IA</strong> / {answer}</p>}
    </div>
  );
}

export function TrainingLessons({
  ai,
  bodyModel,
  defaultOpenFirst = false,
}: {
  ai?: TrainingAiContext;
  bodyModel?: 'male' | 'female';
  defaultOpenFirst?: boolean;
}) {
  return (
    <section aria-label="Aprender calistenia" className="pb-2">
      {defaultOpenFirst && <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><BookOpen size={16} />¿Por dónde empiezo?</h3>}
      {lessons.map((lesson, i) => (
        <TrainingDisclosure key={lesson.title} label={lesson.title} defaultOpen={defaultOpenFirst && i === 0}>
          <div className="space-y-3 px-1 pb-2 text-sm leading-relaxed">
            <p>{lesson.fact}</p>
            <p>{lesson.example}</p>
            {i === 0 && <details>
              <summary className="min-h-10 cursor-pointer text-[var(--accent)]">Ver movimientos</summary>
              <PatternDemo bodyModel={bodyModel} />
            </details>}
            <p className="text-xs text-[var(--ink-soft)]">{lesson.source}</p>
            {ai?.hasConfiguredModel && <ExplainLesson ai={ai} text={lesson.fact} />}
          </div>
        </TrainingDisclosure>
      ))}
      <p className="pt-2 text-xs text-[var(--ink-soft)]">
        <a
          href="https://leverage.fit/es/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--ink)]"
        >
          Ver progresiones visuales en Leverage <ExternalLink size={11} aria-hidden="true" />
        </a>
      </p>
    </section>
  );
}
