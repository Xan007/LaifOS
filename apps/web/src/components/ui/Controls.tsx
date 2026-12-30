import { springs, press, timing } from '../../lib/motion';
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
    'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]',
  quiet:
    'cursor-pointer rounded-full px-3.5 py-2 text-[.8125rem] font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]',
  primary:
    'cursor-pointer rounded-full bg-[var(--accent)] px-4 py-2 text-[.8125rem] font-semibold text-[var(--accent-ink)] transition-opacity hover:opacity-90',
  danger:
    'cursor-pointer rounded-full bg-[var(--danger-soft)] px-4 py-2 text-[.8125rem] font-semibold text-[var(--danger)] transition-opacity hover:opacity-90',
  stepper: 'grid size-11 place-items-center rounded-full bg-[var(--bg-inset)]',
  choice:
    'min-h-11 flex-1 rounded-xl text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]',
  compact:
    'inline-flex min-h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center rounded-full p-1 text-[var(--ink-soft)] hover:text-[var(--ink)]',
};
type ButtonProps = HTMLMotionProps<'button'> & { ref?: React.Ref<HTMLButtonElement> } & {
  variant?: keyof typeof variants;
};
export function Button({
  type = 'button',
  variant,
  className,
  whileTap,
  whileHover,
  ...props
}: ButtonProps) {
  const reduced = useReducedMotion();
  const finePointer = useFinePointer();
  const isCloseOrCompact = variant === 'close' || variant === 'compact';
  const resolvedTap = whileTap ?? (isCloseOrCompact ? { opacity: 0.72 } : press.button);
  const resolvedHover = whileHover ?? (variant === 'primary' ? { opacity: 0.92 } : undefined);
  const classes = variant ? [variants[variant], className].filter(Boolean).join(' ') : className;
  return (
    <motion.button
      data-motion-control=""
      data-variant={variant}
      whileHover={props.disabled || !finePointer || !resolvedHover ? undefined : reduced ? { opacity: 0.9 } : resolvedHover}
      whileTap={props.disabled ? undefined : reduced ? { opacity: 0.76 } : resolvedTap}
      transition={reduced ? timing.quick : springs.snappy}
      type={type}
      className={classes}
      {...props}
    />
  );
}
export const MotionButton = Button;
export function IconButton(props: ButtonProps & { 'aria-label': string }) {
  return <Button whileHover={props.whileHover} whileTap={props.whileTap ?? { opacity: 0.72 }} {...props} />;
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
