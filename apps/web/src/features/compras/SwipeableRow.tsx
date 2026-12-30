import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';

const SWIPE_HINT_KEY = 'laifos:compras-swipe-hint-v1';
const REVEAL_OFFSET = -86;
const FULL_DELETE_OFFSET = -150;
const CHECK_OFFSET = 70;
const FAST_FLICK_DELETE = -560;
const FAST_FLICK_CHECK = 520;

export function SwipeableRow({
  disabled = false,
  checked,
  itemName,
  showHint = false,
  onToggleCheck,
  onDelete,
  children,
}: {
  disabled?: boolean;
  checked: boolean;
  itemName: string;
  showHint?: boolean;
  onToggleCheck: () => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const [revealed, setRevealed] = useState(false);
  const suppressClickRef = useRef(false);

  // Subtle one-time physical peek on touch devices so swipe is discovered without reading text
  useEffect(() => {
    if (!showHint || disabled || reduced || typeof window === 'undefined') return;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (!isCoarse) return;
    try {
      if (localStorage.getItem(SWIPE_HINT_KEY)) return;
      localStorage.setItem(SWIPE_HINT_KEY, '1');
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      void animate(x, [0, 26, 0], { duration: 0.72, ease: [0.22, 1, 0.36, 1] });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [showHint, disabled, reduced, x]);

  const leftOpacity = useTransform(x, [0, 20, CHECK_OFFSET], [0, 0.4, 1]);
  const rightOpacity = useTransform(x, [REVEAL_OFFSET, -18, 0], [1, 0.4, 0]);
  const checkScale = useTransform(x, [16, CHECK_OFFSET, 115], [0.82, 1, 1.1]);
  const deleteScale = useTransform(x, [FULL_DELETE_OFFSET, REVEAL_OFFSET, -16], [1.1, 1, 0.84]);

  const settle = (target: number, velocity = 0) => {
    if (reduced) {
      animate(x, target, { duration: 0.1, ease: 'easeOut' });
    } else {
      animate(x, target, { type: 'spring', stiffness: 420, damping: 34, velocity });
    }
  };

  const closeTray = () => {
    setRevealed(false);
    settle(0);
  };

  const handleDragStart = () => {
    suppressClickRef.current = true;
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const pos = x.get();
    const vx = info.velocity.x;

    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    if (pos <= FULL_DELETE_OFFSET || vx <= FAST_FLICK_DELETE) {
      triggerHaptic('medium');
      setRevealed(false);
      animate(x, -360, { duration: reduced ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] });
      onDelete();
      return;
    }

    if (pos <= -46 || (vx <= -220 && pos < -16)) {
      triggerHaptic('selection');
      setRevealed(true);
      settle(REVEAL_OFFSET, vx);
      return;
    }

    if (!revealed && (pos >= CHECK_OFFSET || (vx >= FAST_FLICK_CHECK && pos > 24))) {
      if (!checked) playCheckSoft();
      triggerHaptic('light');
      setRevealed(false);
      settle(0, vx);
      onToggleCheck();
      return;
    }

    setRevealed(false);
    settle(0, vx);
  };

  return (
    <div className="swipe-row-shell">
      <motion.div className="swipe-tray swipe-tray-left" style={{ opacity: leftOpacity }} aria-hidden="true">
        <motion.span className="swipe-tray-inner" style={{ scale: checkScale }}>
          {checked ? <RotateCcw size={17} /> : <Check size={18} strokeWidth={2.4} />}
          <span>{checked ? 'Pendiente' : 'Al carrito'}</span>
        </motion.span>
      </motion.div>

      <motion.div className="swipe-tray swipe-tray-right" style={{ opacity: rightOpacity }}>
        <button
          type="button"
          className="swipe-delete-btn"
          tabIndex={revealed ? 0 : -1}
          aria-label={`Borrar ${itemName}`}
          onClick={() => {
            triggerHaptic('medium');
            setRevealed(false);
            onDelete();
          }}
        >
          <motion.span className="swipe-tray-inner" style={{ scale: deleteScale }}>
            <Trash2 size={17} />
            <span>Borrar</span>
          </motion.span>
        </button>
      </motion.div>

      <motion.div
        className="swipe-row-foreground"
        drag={disabled ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: -190, right: 110 }}
        dragElastic={0.18}
        dragMomentum={false}
        style={{ x, touchAction: 'pan-y' }}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.stopPropagation();
            e.preventDefault();
            return;
          }
          if (revealed) {
            e.stopPropagation();
            e.preventDefault();
            closeTray();
          }
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}
