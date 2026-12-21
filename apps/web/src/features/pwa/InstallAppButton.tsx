import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { usePwaInstall } from './usePwaInstall';

export function InstallAppButton() {
  const { installed, install } = usePwaInstall();
  const [hint, setHint] = useState<string | null>(null);

  if (installed) return null;

  const handleClick = async () => {
    setHint(null);
    const result = await install();
    if (result === 'ios') {
      setHint('En iPhone/iPad: pulsa Compartir y luego «Añadir a pantalla de inicio».');
    } else if (result === 'manual') {
      setHint('Abre el menú del navegador y elige «Instalar app» o «Añadir a pantalla de inicio».');
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button
        type="button"
        variant="quiet"
        onClick={() => void handleClick()}
        className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--ink)]"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Instalar app
      </Button>
      {hint && (
        <p role="status" className="max-w-[260px] text-right text-[11px] leading-snug text-[var(--ink-soft)]">
          {hint}
        </p>
      )}
    </div>
  );
}
