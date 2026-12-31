import { Info } from 'lucide-react';

export function ProviderInfo({ route, voice = false }: { route: string; voice?: boolean }) {
  if (!route) return null;
  const names = route.split(' → ');
  return (
    <details className="min-w-0 text-left text-xs text-[var(--ink-soft)]">
      <summary aria-label={voice ? 'Proveedores de voz' : 'Proveedores de IA'} className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg hover:text-[var(--ink)]">
        <Info size={15} aria-hidden />
        {voice ? 'Proveedores de voz' : 'Proveedores de IA'}
      </summary>
      <ol className="max-h-36 list-decimal space-y-1 overflow-y-auto overscroll-contain pb-2 pl-5 leading-relaxed [overflow-wrap:anywhere]">
        {names.map((name, i) => <li key={i}>{name}</li>)}
      </ol>
    </details>
  );
}
