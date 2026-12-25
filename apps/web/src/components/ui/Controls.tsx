import { springs, press, hover, timing } from '../../lib/motion';
import { useSyncExternalStore, type ComponentProps } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

const finePointerQuery = '(hover: hover) and (pointer: fine)';
const subscribeFinePointer = (cb: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const mql = window.matchMedia(finePointerQuery);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const getFinePointer = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.(finePointerQuery).matches);

function useFinePointer() {
  return useSyncExternalStore(subscribeFinePointer, getFinePointer, () => true);
}

const variants = {
  close:
    'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]',
  quiet:
    'cursor-pointer rounded-full px-4 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]',
  primary:
    'cursor-pointer rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90',
  stepper: 'grid size-11 place-items-center rounded-full bg-[var(--bg-inset)]',
  choice:
    'min-h-11 flex-1 rounded-xl text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]',
  compact: 'cursor-pointer rounded-full p-1 text-[var(--ink-soft)] hover:text-[var(--ink)]',
};
type ButtonProps = HTMLMotionProps<'button'> & { ref?: React.Ref<HTMLButtonElement> } & {
  variant?: keyof typeof variants;
};
export function Button({
  type = 'button',
  variant,
  className,
  whileTap = press.button,
  whileHover = variant === 'primary' ? hover.action : hover.control,
  ...props
}: ButtonProps) {
  const reduced = useReducedMotion();
  const finePointer = useFinePointer();
  const classes = variant ? [variants[variant], className].filter(Boolean).join(' ') : className;
  return (
    <motion.button
      data-motion-control=""
      whileHover={props.disabled || !finePointer ? undefined : reduced ? { opacity: 0.9 } : whileHover}
      whileTap={props.disabled ? undefined : reduced ? { opacity: 0.76 } : whileTap}
      transition={reduced ? timing.quick : springs.snappy}
      type={type}
      className={classes}
      {...props}
    />
  );
}
export const MotionButton = Button;
export function IconButton(props: ButtonProps & { 'aria-label': string }) {
  return <Button whileTap={press.icon} {...props} />;
}
export function Chip(props: ButtonProps & Required<Pick<ButtonProps, 'aria-pressed'>>) {
  return <Button {...props} />;
}
export function Input({ placeholder, ...props }: ComponentProps<'input'>) {
  return <input data-field="" aria-label={placeholder} placeholder={placeholder} {...props} />;
}
export function SegmentedControl(props: ComponentProps<'div'> & { 'aria-label': string }) {
  return <div role="group" {...props} />;
}

type SearchProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (query: string) => void;
};
export function SearchInput({ onValueChange, ...props }: SearchProps) {
  return <Input {...props} onChange={(event) => onValueChange(event.target.value)} />;
}
