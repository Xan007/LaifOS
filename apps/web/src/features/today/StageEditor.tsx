import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Stage, StageKind, StageVisual } from '@laifos/core';
import { Button, Chip, Input, SegmentedControl } from '../../components/ui/Controls';
import { SPRING_TACTILE, vaultEase } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { StageDates, repeatError } from './StageDates';
import { moveRange, visibleRange } from './stageSchedule';
import { shift } from '../schedule/calendar';
import { StageItemView } from './StageVisuals';
import { StageAppearance } from './StageAppearance';
import '../schedule/schedule.css';

const COUNTDOWN_PRESETS: readonly { label: string; days: number; visual: StageVisual }[] = [
  { label: 'Pedido', days: 5, visual: 'orb' },
  { label: 'Suscripción', days: 30, visual: 'ring' },
  { label: 'Viaje', days: 18, visual: 'hourglass' },
  { label: 'Entrega', days: 7, visual: 'flip' },
];

const STAGE_PRESETS: readonly { label: string; offset: number; length: number; visual: StageVisual }[] = [
  { label: 'Vacaciones', offset: 2, length: 14, visual: 'bar' },
  { label: 'Proyecto', offset: 0, length: 21, visual: 'dots' },
  { label: 'Semestre', offset: 20, length: 112, visual: 'bar' },
];

export function StageEditor({
  stage,
  today,
  save,
  remove,
  busy,
}: {
  stage?: Stage;
  today: string;
  save: (value: Stage) => void;
  remove?: () => void;
  busy: boolean;
}) {
  const reduced = useReducedMotion();
  const [kind, setKind] = useState<StageKind>(stage?.kind ?? (stage ? 'stage' : 'countdown'));
  const [title, setTitle] = useState(stage?.title ?? '');
  const [start, setStart] = useState(stage?.start ?? today);
  const [end, setEnd] = useState(stage?.end ?? shift(today, 7));
  const [visual, setVisual] = useState<StageVisual>(stage?.visual ?? (stage ? 'bar' : 'ring'));
  const [colorHue, setColorHue] = useState<number | undefined>(stage?.colorHue);
  const [repeat, setRepeat] = useState(stage?.repeat);
  const [copy, setCopy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [preset, setPreset] = useState(0);
  const range = { start, end, kind, repeat };
  const valid = Boolean(title.trim()) && end >= start && !repeatError(range);

  function changeDates(dates: { start: string; end: string }) {
    setStart(dates.start);
    setEnd(dates.end);
    setConfirmDelete(false);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <SegmentedControl
        aria-label="Tipo de tiempo"
        className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-inset)] p-1"
      >
        {([
          ['countdown', 'Cuenta regresiva'],
          ['stage', 'Etapa'],
        ] as const).map(([id, label]) => {
          const active = kind === id;
          return (
            <Chip
              key={id}
              aria-pressed={active}
              className={`relative min-h-9 rounded-xl px-2 text-xs font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
              }`}
              onClick={() => {
                if (!active) triggerHaptic('selection');
                setKind(id);
              }}
            >
              {active && (
                <motion.span
                  layoutId="stage-kind-pill"
                  transition={SPRING_TACTILE}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--bg-elevated)] shadow-[0_1px_2px_oklch(0_0_0/0.08)]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </Chip>
          );
        })}
      </SegmentedControl>

      {!stage && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-[var(--ink-soft)]">Ideas</span>
          {kind === 'countdown'
            ? COUNTDOWN_PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  variant="quiet"
                  className="!min-h-8 px-2.5 text-xs"
                  onClick={() => {
                    setTitle(preset.label);
                    setStart(today);
                    setEnd(shift(today, preset.days));
                    setVisual(preset.visual);
                    setPreset(n => n + 1);
                  }}
                >
                  {preset.label}
                </Button>
              ))
            : STAGE_PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  variant="quiet"
                  className="!min-h-8 px-2.5 text-xs"
                  onClick={() => {
                    setTitle(preset.label);
                    setStart(shift(today, -preset.offset));
                    setEnd(shift(today, preset.length - preset.offset - 1));
                    setVisual(preset.visual);
                    setPreset(n => n + 1);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
        </div>
      )}

      <Input
        aria-label="Nombre del tiempo" className="today-field"
        placeholder={kind === 'countdown' ? 'Ej. Llega paquete, Spotify, Viaje' : 'Ej. Vacaciones, Proyecto'}
        maxLength={100}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      {end >= start && (
        <div className="border-y border-[var(--line)] py-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${visual}-${kind}`}
              initial={reduced ? { opacity: 0.6 } : { opacity: 0, scale: 0.985, y: 3 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985, y: -3 }}
              transition={{ duration: 0.16, ease: vaultEase }}
            >
              <StageItemView stage={{ title, ...range, visual, colorHue }} today={today} />
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {copy && <p role="status">Copia independiente. El tiempo original se conserva.</p>}
      {stage?.repeat && !copy && <p className="text-xs text-[var(--ink-soft)]">Estas fechas son las del primer ciclo. Los cambios se aplican a toda la serie.</p>}
      <StageDates
        key={`${kind}-${preset}-${copy}`}
        range={range}
        today={today}
        change={changeDates}
        setRepeat={setRepeat}
        open={copy ? 'start' : null}
      />

      <StageAppearance visual={visual} setVisual={setVisual} colorHue={colorHue} setColorHue={setColorHue} />

      {stage && !copy && (
        <Button variant="quiet" disabled={busy} onClick={() => {
          const current = visibleRange(range, today);
          changeDates(moveRange(range, today > current.end ? today : shift(current.end, 1)));
          setRepeat(undefined);
          setCopy(true);
        }}>Copiar para otras fechas</Button>
      )}

      <div className="app-sheet-actions border-t border-[var(--line)] pt-3">
        {stage && !copy && remove && (
          <Button
            variant={confirmDelete ? 'danger' : 'quiet'}
            disabled={busy}
            className={`app-sheet-actions-start ${confirmDelete ? '' : 'text-[var(--danger)]'}`}
            onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
          >
            {confirmDelete ? 'Confirmar' : stage.repeat ? 'Quitar serie' : 'Quitar'}
          </Button>
        )}
        <Button
          variant="primary"
          disabled={busy || !valid}
          onClick={() =>
            save({
              id: stage && !copy ? stage.id : crypto.randomUUID(),
              title: title.trim(),
              ...range,
              visual,
              colorHue,
              order: stage?.order,
              updatedAt: new Date().toISOString(),
            })
          }
        >
          {copy ? 'Guardar copia' : 'Guardar'}
        </Button>
      </div>
    </div>
  );
}
