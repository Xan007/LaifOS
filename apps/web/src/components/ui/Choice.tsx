import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';

type Props<T extends string | number> = {
  label: string;
  value: T;
  items: { value: T; label: string }[];
  change: (value: T) => void;
};

export function Choice<T extends string | number>({ label, value, items, change }: Props<T>) {
  return (
    <Select.Root<T> items={items} value={value} onValueChange={next => {
      if (next !== null) change(next);
    }}>
      <Select.Trigger aria-label={label} className="choice-trigger inline-flex min-h-11 max-w-full items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-sm">
        <Select.Value className="min-w-0 truncate" /><ChevronDown size={15} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={6} collisionPadding={12} alignItemWithTrigger={false} className="z-[250]">
          <Select.Popup className="choice-menu max-h-[min(50dvh,var(--available-height))] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-1 text-sm text-[var(--ink)]">
            {items.map(item => (
              <Select.Item key={item.value} value={item.value} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 data-[highlighted]:bg-[var(--bg-inset)]">
                <Select.ItemText className="min-w-0">{item.label}</Select.ItemText>
                <Select.ItemIndicator><Check size={16} /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
