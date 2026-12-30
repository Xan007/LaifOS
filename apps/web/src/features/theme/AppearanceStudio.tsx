import { Sheet } from '../../components/ui/Sheet';
import type { AppearanceConfig } from '../../lib/appearance';
import { AppearanceStudioPanel } from './AppearanceStudioPanel';

export function AppearanceStudio({
  open,
  onClose,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  onChange?: (next: AppearanceConfig) => void;
}) {
  return (
    <Sheet open={open} label="Apariencia" size="sm" onClose={onClose} closeLabel="Cerrar apariencia">
      <AppearanceStudioPanel onChange={onChange} />
    </Sheet>
  );
}
