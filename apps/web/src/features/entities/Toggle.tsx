import { Button } from '../../components/ui/Controls';
export function Toggle({
  active,
  set,
  children,
}: {
  active: boolean;
  set: (v: boolean) => void;
  children: string;
}) {
  return (
    <Button role="switch" aria-checked={active} onClick={() => set(!active)}>
      <span className="es-toggle" />
      {children}
    </Button>
  );
}
