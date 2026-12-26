import { useState } from 'react';
import { ArrowRight, Cloud, Code2, LockKeyhole } from 'lucide-react';
import { detectClientOs, type ClientOs } from '@laifos/platform';
import { Button } from '../../../components/ui/Controls';
import type { NativeTarget } from '../../../config/releases';
import { PlatformBadge } from './PlatformBadge';
import { InstallLink, NativeDownloadModal } from './NativeDownloadModal';
import { VaultEmblem } from './VaultEmblem';

const trust = [
  [LockKeyhole, 'Cifrado E2EE local'],
  [Cloud, 'Tu nube o solo local'],
  [Code2, 'Código abierto'],
] as const;

export function WelcomeScreen({ start, existing, native, os = detectClientOs() }: { start: () => void; existing?: () => void; native?: boolean; os?: ClientOs }) {
  const [target, setTarget] = useState<NativeTarget>();
  return (
    <section className="mx-auto max-w-[540px] text-center text-[var(--ink)]">
      <VaultEmblem state="idle" />
      <h1 className="mt-5 text-[32px] leading-[1.1] font-semibold tracking-[-0.04em] text-balance sm:text-[39px]">
        Tu bóveda personal, solo tuya
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-balance text-[var(--ink-soft)]">
        Diario, emociones y hábitos cifrados en tus dispositivos.
      </p>
      <Button
        variant="primary"
        className="mt-7 inline-flex min-h-12 w-full max-w-xs items-center justify-center gap-3 rounded-[14px] text-[15px]"
        onClick={start}
      >
        Crear mi bóveda nueva <ArrowRight size={17} />
      </Button>
      {existing && <Button variant="quiet" className="mx-auto mt-2 flex min-h-11" onClick={existing}>Ya tengo una bóveda</Button>}
      {!native && <><div className="my-6 flex items-center gap-4 text-xs text-[var(--ink-soft)] sm:my-8">
        <span className="h-px flex-1 bg-[var(--line)]" />O instala la app nativa
        <span className="h-px flex-1 bg-[var(--line)]" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
        {(['windows', 'android'] as const).map((key) => (
          <PlatformBadge key={key} target={key} local={os === key} open={() => setTarget(key)} />
        ))}
      </div>
      <InstallLink /></>}
      <footer className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[11px] text-[var(--ink-soft)] sm:mt-10 sm:gap-x-7 sm:text-xs">
        {trust.map(([Icon, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <Icon size={14} />
            {label}
          </span>
        ))}
      </footer>
      <NativeDownloadModal target={target} setTarget={setTarget} os={os} />
    </section>
  );
}
