import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { Toggle } from './Toggle';
import { Preview } from './Preview';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, Plus, Trash2, Play, Pause } from 'lucide-react';
import { type EntityProfile } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
import { ImageFrame } from './ImageFrame';
import type { Timeline } from './hooks/useTimeline';
export function TimelineView({ t, profile }: { t: Timeline; profile: EntityProfile }) {
  const { frames, index, seq, select, update, add, remove, move } = t;
  const [playing, play] = useState(false),
    [i, seek] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (i + 1 >= frames.length && !seq.loop) {
        play(false);
        return;
      }
      seek((i + 1) % frames.length);
    }, 1000 / seq.fps);
    return () => clearInterval(timer);
  }, [playing, i, frames, seq]);
  return (
    <div className="es-time">
      <div className="es-line">
        <strong>Fotogramas</strong>
        <span>
          {index + 1} / {frames.length}
        </span>
      </div>
      <div className="es-strip">
        {frames.map((f, n) => (
          <Button
            key={n}
            aria-label={'Fotograma ' + (n + 1)}
            aria-pressed={n === index}
            onClick={() => select(n)}
          >
            <ImageFrame art={f.art} size={48} />
            {n + 1}
          </Button>
        ))}
      </div>
      <div className="es-line">
        <Button disabled={frames.length >= 63} onClick={() => add()}>
          <Plus />
          Nuevo
        </Button>
        <Button disabled={frames.length >= 63} onClick={() => add(true)} aria-label="Duplicar fotograma">
          <Copy />
          Duplicar
        </Button>
        <Button aria-label="Mover a la izquierda" disabled={!index} onClick={() => move(-1)}>
          <ArrowLeft />
        </Button>
        <Button
          aria-label="Mover a la derecha"
          disabled={index === frames.length - 1}
          onClick={() => move(1)}
        >
          <ArrowRight />
        </Button>
        <Button disabled={frames.length === 1} aria-label="Eliminar fotograma" onClick={remove}>
          <Trash2 />
        </Button>
      </div>
      <Preview profile={profile}>
        <ImageFrame art={frames[playing ? i % frames.length : index].art} size={256} />
      </Preview>
      {frames.length > 1 && (
        <>
          <div className="es-line">
            <Button
              onClick={() => {
                seek(0);
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? 'Pausa' : 'Reproducir'}
            </Button>
            <label>
              <ScaleSlider label="Fotogramas por segundo"
                min={1}
                max={16}
                value={seq.fps}
                change={(next) => update({ fps: next })}
              />{' '}
              {seq.fps} fps
            </label>
          </div>
          <div className="es-line">
            <Toggle active={seq.loop} set={(loop) => update({ loop })}>
              Repetir
            </Toggle>
          </div>
        </>
      )}
    </div>
  );
}
