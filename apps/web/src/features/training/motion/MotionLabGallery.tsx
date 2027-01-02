import { useMemo, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAppearance } from '../../../lib/appearance';
import { ExerciseCharacter, type CharacterHandle } from './ExerciseCharacter';
import { ExerciseMotionDemo } from './ExerciseMotionDemo';
import { evaluateMotionFrame } from './kinematics';
import { MotionDynamicLayer, type DynamicPropsHandle } from './MotionCustomLayer';
import { motionViewBox } from './motionFrame';
import { MOTION_LAB_SHOWCASE, type MotionLabItem } from './motionLabSpecs';
import { MotionGuidesLayer, MotionPropsLayer } from './MotionPropsLayer';
import type { ExerciseMotionSpec } from './types';

const PHASES = [0, 0.25, 0.5, 0.75, 1] as const;

function FrozenFrame({ spec, phase, label }: { spec: ExerciseMotionSpec; phase: number; label: string }) {
  const charRef = useRef<CharacterHandle>(null);
  const backRef = useRef<DynamicPropsHandle>(null);
  const frontRef = useRef<DynamicPropsHandle>(null);
  const viewBox = useMemo(() => motionViewBox(spec), [spec]);
  const pose = useMemo(() => evaluateMotionFrame(spec, phase === 1 ? 0.999 : phase), [spec, phase]);

  return (
    <div className="flex flex-col items-center gap-1">
      <svg viewBox={viewBox} className="block h-[96px] w-full rounded-xl bg-[var(--bg-inset)]/45">
        <MotionPropsLayer props={spec.props} />
        <MotionDynamicLayer ref={backRef} props={spec.props} pose={pose} phase={phase} layer="back" />
        <MotionGuidesLayer guides={spec.guides} />
        <ExerciseCharacter ref={charRef} spec={spec} pose={pose} />
        <MotionDynamicLayer ref={frontRef} props={spec.props} pose={pose} phase={phase} layer="front" />
      </svg>
      <span className="text-[11px] font-medium tabular-nums text-[var(--ink-soft)]">{label}</span>
    </div>
  );
}

function LabExerciseRow({ item }: { item: MotionLabItem }) {
  return (
    <section className="border-t border-[var(--line)] py-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">{item.title}</h2>
        <span className="text-xs font-medium text-[var(--ink-soft)]">{item.tag}</span>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        <ExerciseMotionDemo spec={item.spec} exerciseName={item.title} compact />
        <div className="grid grid-cols-5 gap-2">
          {PHASES.map((phase) => (
            <FrozenFrame
              key={phase}
              spec={item.spec}
              phase={phase}
              label={`${Math.round(phase * 100)}%`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function MotionLabGallery() {
  const { isDark, update } = useAppearance();

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink)]">
      <div className="mx-auto max-w-6xl px-5 py-8">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-4 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
              LaifOS Motion Lab
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
              Biomecánica 2D y props nativos (0%, 25%, 50%, 75%, 100%)
            </h1>
          </div>
          <button
            type="button"
            onClick={() => update({ mode: isDark ? 'light' : 'dark' })}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink-soft)]"
          >
            {isDark ? <Sun size={14} /> : <Moon size={14} />}
            <span>{isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
          </button>
        </header>

        {MOTION_LAB_SHOWCASE.map((item) => (
          <LabExerciseRow key={item.id} item={item} />
        ))}
      </div>
    </main>
  );
}
