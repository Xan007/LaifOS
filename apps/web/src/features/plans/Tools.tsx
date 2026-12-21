import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { InkStroke, InkHint } from './InkStroke';
import { beats } from '../../lib/motion';
import { IconButton } from '../../components/ui/Controls';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MediaPickerModal } from '../../components/ui/MediaPickerModal';
import { inks, type Art } from './model';

export function Colors({ value, choose }: { value: string; choose: (s: string) => void }) {
  return (
    <div className="flex justify-between">
      {inks.map((color, i) => (
        <IconButton
          key={color}
          aria-label={['Coral', 'Mostaza', 'Jade', 'Azul', 'Violeta', 'Rosa', 'Tema'][i]}
          aria-pressed={value === color}
          onClick={() => choose(color)}
        >
          <span className="pl-dot" style={{ background: color }} />
        </IconButton>
      ))}
    </div>
  );
}

export function Mark({
  art,
  large,
  stepId,
  previewInk,
}: {
  art?: Art;
  large?: boolean;
  stepId?: string;
  previewInk?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      id={stepId ? `plan-mark-${stepId}` : undefined}
      layout={large !== undefined}
      layoutDependency={large}
      className="pl-box"
    >
      {!art && previewInk && <InkHint ink={previewInk} />}
      <AnimatePresence initial={false}>
        {art && (
          <motion.span
            className="absolute inset-0"
            initial={
              reduce
                ? false
                : {
                    scale: .92,
                    opacity: 0,
                    clipPath: art.ink ? 'circle(75% at 50% 50%)' : 'circle(2% at 50% 50%)',
                  }
            }
            animate={{ scale: reduce ? 1 : [.92, 1.07, 1], opacity: 1, clipPath: 'circle(75% at 50% 50%)' }}
            exit={{ opacity: 0, scale: reduce ? 1 : .94 }}
            transition={{ ...beats.slide, scale: beats.tap }}
          >
            {art.gif && (
              <img
                alt=""
                src={art.gif}
                style={{
                  maskImage: art.mask ? 'url(' + art.mask + ')' : undefined,
                  maskSize: '100% 100%',
                }}
              />
            )}
            {art.ink && <InkStroke ink={art.ink} reduced={!!reduce} />}
            {art.drawing && <img className="absolute inset-0" src={art.drawing} alt="" />}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}

export function Picker({ choose, close }: { choose: (url: string) => void; close: () => void }) {
  return (
    <MediaPickerModal
      open
      mode="inline-gif"
      portalTarget={document.querySelector<HTMLDialogElement>('dialog.pl-sheet[open]')}
      onSelect={({ url }) => choose(url)}
      onClose={close}
    />
  );
}
export function Tone({ value, set }: { value: number; set: (n: number) => void }) {
  return (
    <label className="pl-range">
      Tono
      <ScaleSlider label="Tono" min={0} max={360} value={value} change={(next) => set(next)} />
      {value}°
    </label>
  );
}
