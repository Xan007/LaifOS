import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Button, Input } from '../Controls';

export function CookDone({
  recipeName,
  onSaveAndExit,
}: {
  recipeName: string;
  onSaveAndExit: (note: string) => void;
}) {
  const [note, setNote] = useState('');
  const reduced = useReducedMotion();

  return (
    <div className="cook-done">
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden
        className="cook-done-icon"
      >
        <motion.circle
          cx="32"
          cy="32"
          r="28"
          stroke="currentColor"
          strokeWidth="3"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        />
        <motion.path
          d="M20 33 L28 41 L44 24"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, delay: 0.25, ease: 'easeOut' }}
        />
      </svg>
      <h2 className="cook-step-title">Listo, a disfrutar</h2>
      <p className="cook-done-sub">{recipeName}</p>
      <label className="cook-done-note">
        Guardar una nota para la próxima vez (opcional)
        <Input
          placeholder="Ej. Con un poquito menos de sal queda perfecta"
          maxLength={240}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <Button variant="primary" className="cook-btn-lg" onClick={() => onSaveAndExit(note.trim())}>
        {note.trim() ? 'Guardar nota y salir' : 'Terminar'}
      </Button>
    </div>
  );
}
