import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Keyboard, LayoutGrid, MousePointer2, PawPrint, Undo2, X } from 'lucide-react';
import { detectClientOs, usePlatform, type ClientOs } from '@laifos/platform';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Controls';
import { releases, type NativeTarget } from '../../../config/releases';
import { qrImage } from '../../../lib/qr';
import { usePwaInstallPrompt } from '../../../hooks/usePwaInstallPrompt';
import { PlatformIcon } from './PlatformBadge';

const targets = ['windows', 'android'] as const;
const benefits = {
  windows: [
    [Keyboard, 'Entrada rápida con Ctrl + Alt + L'],
    [PawPrint, 'Tu entidad en el escritorio'],
    [MousePointer2, 'Acceso desde la bandeja del sistema'],
  ],
  android: [
    [LayoutGrid, 'Widget de inicio'],
    [Bell, 'Avisos locales sin servidor'],
    [Undo2, 'Gesto atrás integrado'],
  ],
} as const;
export function InstallLink() {
  const { canInstallPwa, promptPwaInstall } = usePwaInstallPrompt();
  return canInstallPwa ? (
    <Button className="min-h-10 text-xs underline-offset-4 hover:underline" onClick={promptPwaInstall}>
      Instalar esta versión web (PWA)
    </Button>
  ) : null;
}

export function NativeDownloadModal({
  target,
  setTarget,
  os = detectClientOs(),
}: {
  target?: NativeTarget;
  setTarget: (next?: NativeTarget) => void;
  os?: ClientOs;
}) {
  const selected = target ?? 'windows';
  const pc = selected === 'windows';
  const url = releases[selected];
  const version = url?.match(/\/download\/v(\d+\.\d+\.\d+)\//)?.[1] ?? releases.version;
  const [qr, setQr] = useState('');
  const link =
    target === 'android' && ['windows', 'macos', 'linux'].includes(os)
      ? url ||
        (location.protocol === 'https:' && location.hostname !== 'localhost'
          ? location.origin + '/'
          : undefined)
      : undefined;
  useEffect(() => {
    let live = true;
    setQr('');
    if (link)
      void qrImage(link)
        .then((src) => {
          if (live) setQr(src);
        })
        .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [link]);
  return (
    <Modal open={!!target} onClose={() => setTarget()} label="Usar app nativa">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Usar app nativa</h2>
        <IconButton aria-label="Cerrar" onClick={() => setTarget()}>
          <X size={18} />
        </IconButton>
      </div>
      <div className="my-5 flex rounded-2xl bg-[var(--bg-inset)] p-1">
        {targets.map((key) => (
          <button
            type="button"
            key={key}
            onClick={() => setTarget(key)}
            aria-pressed={key === selected}
            className="relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm"
          >
            {key === selected && (
              <motion.span
                layoutId="native-target"
                className="absolute inset-0 rounded-xl bg-[var(--bg-elevated)]"
              />
            )}
            <span className="relative flex items-center gap-2">
              <PlatformIcon target={key} size={16} />
              {key === 'windows' ? 'PC (Windows)' : 'Android'}
            </span>
          </button>
        ))}
      </div>
      <ul className="space-y-3 text-sm">
        {benefits[selected].map(([Icon, label]) => (
          <li key={label} className="flex items-center gap-3">
            <Icon size={16} />
            {label}
          </li>
        ))}
      </ul>
      <p className="my-5 border-b border-[var(--line)] pb-4 text-xs text-[var(--ink-soft)]">
        {pc ? 'Windows 10 u 11 con WebView2' : 'Android 6 o posterior con WebView actualizado'} /{' '}
        {version ? 'Versión ' + version : 'Versión por confirmar'}
      </p>
      {url ? (
        <>
          <a
            className="flex min-h-12 items-center justify-center rounded-[14px] bg-[var(--accent)] px-3 text-sm font-medium text-[var(--accent-ink)]"
            href={url}
            rel="noreferrer"
          >
            {pc ? 'Descargar para Windows (.exe / .msi)' : 'Descargar APK para Android'}
          </a>
          <p className="mt-3 text-xs">Trae tu bóveda desde Dropbox, Google Drive o un archivo .laifos.</p>
        </>
      ) : (
        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Instalador en preparación</h3>
          <p className="leading-relaxed text-[var(--ink-soft)]">
            Mientras se publica, puedes usar la web, instalarla como PWA desde un navegador compatible o
            compilar la app desde el repositorio.
          </p>
          <InstallLink />
          {releases.page && (
            <a className="block underline underline-offset-4" href={releases.page} rel="noreferrer">
              Ver versiones publicadas
            </a>
          )}
        </div>
      )}
      {link && qr && (
        <figure className="mt-4 flex items-center gap-4 text-xs">
          <img src={qr} className="size-32 rounded-xl" alt="Código QR para Android" />
          <figcaption>Escanea para {url ? 'descargar el APK' : 'abrir la web en tu teléfono'}.</figcaption>
        </figure>
      )}
    </Modal>
  );
}

export function NativeAccess() {
  const [target, setTarget] = useState<NativeTarget>();
  if (usePlatform().runtime !== 'web') return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-3 text-xs text-[var(--ink-soft)]">
      Usar app nativa
      {targets.map((key) => (
        <Button
          key={key}
          onClick={() => setTarget(key)}
          className="flex min-h-10 items-center gap-1.5 rounded-xl px-2 hover:bg-[var(--bg-inset)]"
        >
          <PlatformIcon target={key} size={14} />
          {key === 'windows' ? 'Windows' : 'Android'}
        </Button>
      ))}
      <NativeDownloadModal target={target} setTarget={setTarget} />
    </div>
  );
}
