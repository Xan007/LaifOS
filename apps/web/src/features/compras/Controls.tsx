import { useId, type ComponentProps, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Button as BaseButton, Input, SegmentedControl } from '../../components/ui/Controls';
import { springs, press } from '../../lib/motion';
import { units, type PriceBookEntry } from '@laifos/core';
export { Input };
export function Button({ variant, className = '', ...props }: ComponentProps<typeof BaseButton>) {
  return (
    <BaseButton whileTap={press.icon} className={(variant === 'primary' ? 'primary ' : '') + className} {...props} />
  );
}
export const Chip = Button;
export function Switcher<T extends string | number>({
  label,
  options,
  current,
  select,
  format = String,
}: {
  label: string;
  options: readonly T[];
  current: T;
  select: (x: T) => void;
  format?: (x: T) => ReactNode;
}) {
  const id = useId();
  return (
    <SegmentedControl className="modes" aria-label={label}>
      {options.map((x) => (
        <Chip key={x} aria-pressed={current === x} onClick={() => select(x)}>
          {current === x && <motion.span className="indicator" layoutId={id} transition={springs.snappy} />}
          {format(x)}
        </Chip>
      ))}
    </SegmentedControl>
  );
}
type Unit = PriceBookEntry['unit'];
export function Measure({
  label,
  placeholder,
  value,
  change,
  unit,
  choose,
  options = units.options,
}: {
  label: string;
  placeholder?: string;
  value: string;
  change: (s: string) => void;
  unit: Unit;
  choose: (u: Unit) => void;
  options?: readonly Unit[];
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="measure">
        <Input
          id={id}
          placeholder={placeholder ?? 'Ej. 500'}
          inputMode="decimal"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
        <Switcher label="Unidad" options={options} current={unit} select={choose} />
      </div>
    </div>
  );
}
