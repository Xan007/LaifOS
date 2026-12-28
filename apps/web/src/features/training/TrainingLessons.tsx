import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen } from 'lucide-react';
import { createOptionalStarterLibrary } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { timing } from '../../lib/motion';
import { MusclePickerMap } from './MusclePickerMap';
import type { TrainingAiContext } from './types';

const lessons = [
  {
    title: 'Armar una rutina',
    fact: 'Trabajar los grandes grupos musculares con regularidad es un buen punto de partida. Para adultos sanos, la guía del ACSM propone al menos dos días por semana.',
    example: 'Una sesión de ejemplo combina un empuje, un tirón, piernas y abdomen. Elige una variante que puedas controlar. En Nueva rutina puedes buscar cada movimiento por nombre.',
    source: 'ACSM, Resistance Training Prescription, 2026. Currier et al., 2023. PMID 37414459.',
  },
  {
    title: 'Progresar en flexiones',
    fact: 'Un estudio pequeño con 18 hombres jóvenes observó mejoras similares con flexiones y press de banca a carga baja comparable. El resultado depende de la variante y del esfuerzo.',
    example: 'Prueba pared, apoyo elevado firme y suelo, en ese orden. Cuando controles la variante actual, prueba una más difícil manteniendo las demás variables.',
    source: 'Kikuchi y Nakazato, 2017. PMID 29541130. NHS, Strength exercises.',
  },
  {
    title: 'Comer para entrenar',
    fact: 'Una alimentación variada puede incluir legumbres, cereales integrales, frutas y verduras. Una revisión en adultos sanos halló un beneficio adicional modesto de la proteína suplementaria junto al entrenamiento de fuerza.',
    example: 'Una idea de comida con proteína, carbohidratos y fibra es arroz con lentejas, tomate y aguacate. Adáptala a tus gustos y necesidades.',
    source: 'OMS, Alimentación saludable. Morton et al., 2018. PMID 28698222.',
  },
  {
    title: 'Descanso y hábitos',
    fact: 'Mantener horarios parecidos para acostarse y levantarse puede ayudar a dormir mejor.',
    example: 'Elige una sola señal para cerrar el día, como dejar preparada la ropa al terminar de cenar. Si un día cambia el plan, retoma cuando puedas.',
    source: 'CDC, About Sleep, 2024.',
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
        {loading ? 'Preparando…' : 'Enviar el primer párrafo a la IA para simplificarlo'}
      </Button>
      <p className="text-xs text-[var(--ink-soft)]">{ai.modelSummary}</p>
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
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><BookOpen size={16} />Guía de calistenia</h3>
      {lessons.map((lesson, i) => (
        <TrainingDisclosure key={lesson.title} label={lesson.title} defaultOpen={defaultOpenFirst && i === 0}>
          <div className="space-y-3 px-1 pb-2 text-sm leading-relaxed">
            <p>{lesson.fact}</p>
            {i === 0 && <PatternDemo bodyModel={bodyModel} />}
            <p>{lesson.example}</p>
            <p className="text-xs text-[var(--ink-soft)]">{lesson.source}</p>
            {ai?.hasConfiguredModel && <ExplainLesson ai={ai} text={lesson.fact} />}
          </div>
        </TrainingDisclosure>
      ))}
    </section>
  );
}
