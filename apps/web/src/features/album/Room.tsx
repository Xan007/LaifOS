import { useRef, useState, type PointerEvent } from 'react';
import {
  BookOpen,
  Dumbbell,
  Images,
  ImagePlus,
  LampDesk,
  Pencil,
  RotateCw,
  Sticker,
  Trash2,
  Trees,
  X,
} from 'lucide-react';
import type { AlbumScene } from '@laifos/core';
import { MediaPickerModal } from '../../components/ui/MediaPickerModal';
import { Button } from '../../components/ui/Controls';
import { allowedImage } from '../../lib/mediaSafety';
import { ClassicRoom } from './ClassicRoom';
import { Jar } from './Jar';
import { papers,completedPlans,orderedPlans } from './history';
import { useScene } from './useScene';
import { Collection } from './Origami';
import type { AlbumData, Page } from './Album';
import './scene.css';

const looks = [
  ['twilight', 'Atardecer', 'url(/covers/twilight-window.jpg)'],
  ['rain', 'Lluvia', 'url(/covers/rainy-dusk.jpg)'],
  ['linen', 'Lino', 'url(/covers/linen-morning.jpg)'],
  ['green', 'Eucalipto', 'url(/covers/eucalyptus-cup.jpg)'],
  ['inky', 'Tinta', 'radial-gradient(ellipse at 20% 110%,oklch(62% .12 290),oklch(26% .065 266) 80%)'],
  ['melon', 'Melón', 'linear-gradient(155deg,oklch(91% .09 77),oklch(72% .125 15))'],
  ['moss', 'Musgo', 'linear-gradient(15deg,oklch(44% .067 171),oklch(87% .064 119))'],
  ['mist', 'Niebla', 'linear-gradient(160deg,oklch(76% .09 250),oklch(91% .058 332))'],
  ['plain', 'Papel', 'var(--bg-inset)'],
  ['desk', 'Escritorio', 'oklch(88% .062 83)'],
];
const links = { plans: 'Álbum', jar: 'Papelitos', moves: 'Entreno', trees: 'Hábitos', journal: 'Diario' };
type Piece = AlbumScene['stickers'][number];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
function positioned(piece: Piece): Piece {
  const edge = piece.width / 2;
  return { ...piece, x: clamp(piece.x, edge, 100 - edge), y: clamp(piece.y, edge * 1.26, 100 - edge * 1.26) };
}
const safe = (value: string) => allowedImage(value) || /^\/(stickers|covers)\/[a-z-]+\.jpg$/.test(value);

export function Room({ data, open }: { data: AlbumData; open: (page: Page) => void }) {
  const { scene, save, state, error } = useScene();
  const [draft, edit] = useState<AlbumScene>();
  const [picker, pick] = useState<'background' | 'sticker'>();
  const [active, select] = useState('');
  const drag = useRef<{ x: number; y: number; piece: Piece; pointer: number } | undefined>(undefined);
  const canvas = useRef<HTMLDivElement>(null);
  const items=papers(data.tasks.list);
  const count=items.length;
  const ordered=orderedPlans(completedPlans(data.plans),scene.order);
  const titles=ordered.slice(0,4).map(p=>p.title);
  const current = draft ?? scene;
  const target = current.stickers.find((p) => p.id === active);
  const plain = current.background !== 'desk';
  const background = looks.find(([id]) => id === current.background)?.[2] ?? looks[0][2];
  function change(part: Partial<Piece>) {
    if (!draft || !target) return;
    edit({ ...draft, stickers: draft.stickers.map((p) => (p.id === active ? positioned({ ...p, ...part }) : p)) });
  }
  function add(url: string) {
    if (!draft || !safe(url)) return;
    if (picker === 'background') edit({ ...draft, background: 'custom', custom: url });
    else {
      const id = crypto.randomUUID();
      edit({ ...draft, stickers: [...draft.stickers, { id, src: url, x: 50, y: 50, width: 30, angle: 0 }] });
      select(id);
    }
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || start.pointer !== e.pointerId || !canvas.current) return;
    const box = canvas.current.getBoundingClientRect();
    change({
      x: start.piece.x + ((e.clientX - start.x) * 100) / box.width,
      y: start.piece.y + ((e.clientY - start.y) * 100) / box.height,
    });
  }
  if (state === 'failed') return <p role="alert">No se pudo abrir el fondo. Vuelve a abrir Mi colección.</p>;
  return (
    <>
      <div
        ref={canvas}
        data-no-swipe="true"
        className="scene"
        style={{ backgroundImage: background.includes('(') && !background.startsWith('var') ? background : undefined }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) select('');
        }}
      >
        {!plain && (
          <div inert={!!draft}>
            <ClassicRoom data={{...data, plans:ordered}} open={open} />
          </div>
        )}
        {current.background === 'custom' && current.custom && safe(current.custom) && (
          <img className="scene-cover" referrerPolicy="no-referrer" src={current.custom} alt="" />
        )}
        {plain&&!draft&&<Collection items={items} titles={titles} open={open}/>}
        {current.stickers.map(
          (p, i) =>
            safe(p.src) && (
              <button
                key={p.id}
                className="scene-piece"
                aria-label={!draft && p.link ? links[p.link] : 'Sticker ' + (i + 1)}
                aria-pressed={draft ? active === p.id : undefined}
                disabled={!draft && !p.link}
                onClick={() => {
                  if (!draft && p.link) {
                    if (p.link === 'trees' || p.link === 'moves') data.visit(p.link);
                    else open(p.link);
                  }
                }}
                style={{ left: p.x + '%', top: p.y + '%', width: p.width + '%', rotate: p.angle + 'deg' }}
                onFocus={() => select(p.id)}
                onPointerDown={(e) => {
                  if (!e.isPrimary || !draft) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { piece: p, pointer: e.pointerId, x: e.clientX, y: e.clientY };
                  select(p.id);
                  edit({ ...draft, stickers: [...draft.stickers.filter((s) => s.id !== p.id), p] });
                }}
                onPointerMove={move}
                onPointerUp={() => {
                  drag.current = undefined;
                }}
                onLostPointerCapture={() => {
                  drag.current = undefined;
                }}
                onKeyDown={(e) => {
                  if (!draft || !e.key.startsWith('Arrow')) return;
                  e.preventDefault();
                  change({
                    x: p.x + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
                    y: p.y + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'),
                  });
                }}
              >
                <img referrerPolicy="no-referrer" src={p.src} draggable={false} alt="" />
              </button>
            ),
        )}
        {!draft && (
          <button
            aria-label="Personalizar"
            className="scene-edit"
            disabled={state !== 'ready'}
            onClick={() => {
              edit(scene);
              select('');
            }}
          >
            <Pencil size={17} />
          </button>
        )}
      </div>
      {draft ? (
        <div className="scene-tools">
          <div className="scene-swatches" aria-label="Fondos">
            {looks.map(([id, label, fill]) => (
              <button
                key={id}
                title={label}
                aria-label={label}
                aria-pressed={current.background === id}
                style={{ background: fill, backgroundSize: 'cover', backgroundPosition: 'center' }}
                onClick={() => edit({ ...draft, background: id, custom: undefined })}
              >
                {id === 'desk' && <LampDesk size={17} color="#634b39" />}
              </button>
            ))}
          </div>
          {target && (
            <div className="scene-scale">
              <select
                aria-label="Al tocar el sticker"
                value={target.link ?? ''}
                onChange={(e) => change({ link: (e.target.value || undefined) as Piece['link'] })}
              >
                <option value="">Sin atajo</option>
                {Object.entries(links).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="range"
                aria-label="Tamaño"
                min="12"
                max="65"
                value={target.width}
                onChange={(e) => change({ width: Number(e.target.value) })}
              />
              <button
                aria-label="Girar"
                onClick={() => change({ angle: target.angle >= 180 ? -165 : target.angle + 15 })}
              >
                <RotateCw size={17} />
              </button>
              <button
                aria-label="Quitar sticker"
                onClick={() => {
                  edit({ ...draft, stickers: draft.stickers.filter((p) => p.id !== active) });
                  select('');
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
          )}
          <div className="scene-actions">
            <button onClick={() => pick('background')}>
              <ImagePlus size={16} />
              Fondo
            </button>
            <button onClick={() => pick('sticker')}>
              <Sticker size={16} />
              GIF o sticker
            </button>
            <button aria-label="Cancelar edición" disabled={state === 'saving'} onClick={() => edit(undefined)}>
              <X size={17} />
            </button>
            <Button
              variant="primary"
              disabled={state === 'saving'}
              onClick={async () => {
                if (await save(draft)) edit(undefined);
              }}
            >
              Listo
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
          {picker && (
            <MediaPickerModal
              open
              mode={picker === 'background' ? 'inline-image' : 'sticker'}
              defaultTab={picker === 'background' ? 'upload' : 'klipy'}
              onClose={() => pick(undefined)}
              onSelect={({ url }) => add(url)}
            />
          )}
        </div>
      ) : (
        plain && (
          <nav aria-label="Mi colección" className="scene-links">
            <button onClick={() => open('plans')}>
              <Images size={21} />
              Álbum
            </button>
            <button onClick={() => open('jar')}>
              <Jar count={count} />
              Papelitos
            </button>
            <button onClick={() => data.visit('moves')}>
              <Dumbbell size={21} />
              Entreno
            </button>
            <button onClick={() => data.visit('trees')}>
              <Trees size={21} />
              Hábitos
            </button>
            <button onClick={() => open('journal')}>
              <BookOpen size={21} />
              Diario
            </button>
          </nav>
        )
      )}
    </>
  );
}
