import { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { classSlotSchema, type ClassSlot } from '@laifos/core';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { TodaySheet } from '../today/TodaySheet';
import { days } from '../schedule/calendar';
import { fromMinutes, subjectHue, toMinutes } from './campusSchedule';

const DURATION_PRESETS = [
  { minutes: 60, label: '1 h' },
  { minutes: 90, label: '1 h 30' },
  { minutes: 120, label: '2 h' },
] as const;

const MAX_END_MIN = 23 * 60 + 45;

function formatHmTyping(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

function isValidHm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function ClassSlotSheet({
  initial,
  existing,
  existingCourses = [],
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  initial: ClassSlot;
  existing: boolean;
  existingCourses?: readonly string[];
  busy: boolean;
  onClose: () => void;
  onSave: (slots: ClassSlot[]) => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
}) {
  const formId = useId();
  const [title, setTitle] = useState(initial.title);
  const [selectedDays, setSelectedDays] = useState<number[]>([initial.day]);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [room, setRoom] = useState(initial.room);
  const [teacher, setTeacher] = useState(initial.teacher);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const startMin = isValidHm(start) ? toMinutes(start) : null;
  const endMin = isValidHm(end) ? toMinutes(end) : null;
  const activeDuration = startMin !== null && endMin !== null && endMin > startMin ? endMin - startMin : null;

  function applyStart(nextStartMin: number) {
    const clampedStart = Math.max(0, Math.min(23 * 60 + 30, nextStartMin));
    const currentDur = activeDuration ?? 120;
    const nextEnd = Math.min(MAX_END_MIN, clampedStart + currentDur);
    setStart(fromMinutes(clampedStart));
    if (nextEnd > clampedStart) setEnd(fromMinutes(nextEnd));
    setError('');
  }

  function applyDuration(minutes: number) {
    const base = startMin ?? toMinutes('08:00');
    if (startMin === null) setStart('08:00');
    setEnd(fromMinutes(Math.min(MAX_END_MIN, base + minutes)));
    setError('');
  }

  function toggleDay(day: number) {
    if (existing) {
      setSelectedDays([day]);
      return;
    }
    setSelectedDays((prev) => {
      if (prev.includes(day)) return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const daysToSave = existing ? [selectedDays[0] ?? initial.day] : selectedDays;
    if (!daysToSave.length) {
      setError('Elige al menos un día.');
      return;
    }
    const built: ClassSlot[] = [];
    for (let i = 0; i < daysToSave.length; i += 1) {
      const parsed = classSlotSchema.safeParse({
        id: existing || i === 0 ? initial.id : crypto.randomUUID(),
        title,
        day: daysToSave[i]!,
        start,
        end,
        room,
        teacher,
      });
      if (!parsed.success) {
        if (!title.trim()) setError('Ponle nombre a la materia.');
        else setError('Usa horas de 00:00 a 23:59 y termina después de empezar.');
        return;
      }
      built.push(parsed.data);
    }
    const ok = await onSave(built);
    if (ok) onClose();
  }

  return (
    <TodaySheet title={existing ? 'Editar clase' : 'Nueva clase'} close={() => { if (!busy) onClose(); }}
      footer={(
        <div className="app-sheet-actions">
          {existing && onDelete && (
            <Button
              variant={confirmDelete ? 'danger' : 'quiet'}
              disabled={busy}
              className="app-sheet-actions-start"
              onClick={async () => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                const ok = await onDelete();
                if (ok) onClose();
              }}
            >
              {confirmDelete ? 'Confirmar borrado' : 'Borrar'}
            </Button>
          )}
          <Button variant="quiet" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>Guardar</Button>
        </div>
      )}
    >
      <form id={formId} className="grid min-w-0 gap-4" onSubmit={(e) => { void handleSubmit(e); }}>
        <div className="grid gap-2">
          <label className="grid gap-1 text-xs font-medium text-[var(--ink-soft)]">
            Materia
            <Input
              autoFocus
              className="today-field"
              required
              placeholder="Ej. Cálculo diferencial"
              maxLength={100}
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError(''); }}
            />
          </label>
          {!existing && existingCourses.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Materias existentes">
              {existingCourses.map((course) => {
                const active = title.trim().toLocaleLowerCase('es') === course.toLocaleLowerCase('es');
                return (
                  <Chip
                    key={course}
                    aria-pressed={active}
                    className="inline-flex !min-h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                    onClick={() => { setTitle(course); setError(''); }}
                  >
                    {!active && (
                      <span
                        aria-hidden
                        className="size-1.5 rounded-full"
                        style={{ background: `oklch(0.68 0.14 ${subjectHue(course)})` }}
                      />
                    )}
                    <span className="max-w-[160px] truncate">{course}</span>
                  </Chip>
                );
              })}
            </div>
          )}
        </div>

        <fieldset className="grid min-w-0 gap-2">
          <legend className="text-xs font-medium text-[var(--ink-soft)]">
            {existing ? 'Día' : 'Días'}
          </legend>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day, idx) => (
              <Chip
                key={day}
                aria-pressed={selectedDays.includes(idx)}
                className="min-h-10 rounded-xl bg-[var(--bg-inset)] px-0 text-xs font-medium capitalize text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                onClick={() => toggleDay(idx)}
              >
                {day}
              </Chip>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-2.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1">
              <span className="text-xs font-medium text-[var(--ink-soft)]">Inicio</span>
              <div className="flex min-w-0 items-center gap-1 overflow-hidden rounded-[13px] bg-[var(--bg-inset)] px-1.5 py-1">
                <IconButton
                  variant="compact"
                  aria-label="Restar 30 minutos al inicio"
                  className="shrink-0"
                  onClick={() => applyStart((startMin ?? 480) - 30)}
                >
                  <Minus size={14} />
                </IconButton>
                <Input
                  aria-label="Hora de inicio"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="08:00"
                  className="w-0 min-w-0 flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-[var(--ink)]"
                  value={start}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { setStart(formatHmTyping(e.target.value)); setError(''); }}
                />
                <IconButton
                  variant="compact"
                  aria-label="Sumar 30 minutos al inicio"
                  className="shrink-0"
                  onClick={() => applyStart((startMin ?? 480) + 30)}
                >
                  <Plus size={14} />
                </IconButton>
              </div>
            </div>

            <div className="grid min-w-0 gap-1">
              <span className="text-xs font-medium text-[var(--ink-soft)]">Fin</span>
              <div className="flex min-w-0 items-center gap-1 overflow-hidden rounded-[13px] bg-[var(--bg-inset)] px-1.5 py-1">
                <IconButton
                  variant="compact"
                  aria-label="Restar 30 minutos al fin"
                  className="shrink-0"
                  onClick={() => {
                    const next = Math.max((startMin ?? 0) + 30, (endMin ?? 600) - 30);
                    setEnd(fromMinutes(next));
                    setError('');
                  }}
                >
                  <Minus size={14} />
                </IconButton>
                <Input
                  aria-label="Hora de fin"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="10:00"
                  className="w-0 min-w-0 flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-[var(--ink)]"
                  value={end}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { setEnd(formatHmTyping(e.target.value)); setError(''); }}
                />
                <IconButton
                  variant="compact"
                  aria-label="Sumar 30 minutos al fin"
                  className="shrink-0"
                  onClick={() => {
                    setEnd(fromMinutes(Math.min(MAX_END_MIN, (endMin ?? 600) + 30)));
                    setError('');
                  }}
                >
                  <Plus size={14} />
                </IconButton>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Duración">
            {DURATION_PRESETS.map((preset) => (
              <Chip
                key={preset.minutes}
                aria-pressed={activeDuration === preset.minutes}
                className="min-h-8 rounded-full bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                onClick={() => applyDuration(preset.minutes)}
              >
                {preset.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-medium text-[var(--ink-soft)]">
            Salón
            <Input
              className="today-field"
              placeholder="Ej. Bloque B-204"
              maxLength={100}
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-[var(--ink-soft)]">
            Profesor
            <Input
              className="today-field"
              placeholder="Ej. Prof. Morales"
              maxLength={100}
              value={teacher}
              onChange={(e) => setTeacher(e.target.value)}
            />
          </label>
        </div>

        {error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>}
      </form>
    </TodaySheet>
  );
}
