import { qrImage } from '../../lib/qr';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { connectionLink } from './connection';

export function DeviceLink({ serverUrl, accountKey }: { serverUrl: string; accountKey: string }) {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState('');
  const [feedback, setFeedback] = useState('');
  const link = connectionLink(serverUrl, accountKey);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setImage('');
    setFeedback('');
    void qrImage(link).then(src => {
      if (active) setImage(src);
    }).catch(() => { if (active) setFeedback('No se pudo generar el QR. Copia el enlace.'); });
    return () => { active = false; };
  }, [link, open]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback('Enlace copiado');
    } catch {
      setFeedback('Selecciona el enlace para copiarlo manualmente.');
    }
  }

  return <>
    <Button variant="primary" className="min-h-11" onClick={() => setOpen(true)}>
      Conectar celular u otro dispositivo
    </Button>
    <Modal open={open} onClose={() => setOpen(false)} label="Conectar otro dispositivo" size="sm">
      <div className="space-y-4 text-sm text-[var(--ink)]">
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />
        <h2 className="text-lg font-semibold">Conectar otro dispositivo</h2>
        <p>Escanea con la cámara del celular y escribe tu contraseña maestra allí.</p>
        {image && <img className="mx-auto w-60 max-w-full rounded-xl" src={image} alt="QR para conectar otro dispositivo" />}
        <p className="text-xs text-[var(--ink-soft)]">El enlace solo comparte tu servidor y tu alias.</p>
        <p className="select-all break-all text-xs">{link}</p>
        <p role="status" className="text-xs">{feedback}</p>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void copy()}>Copiar enlace</Button>
          <Button variant="quiet" onClick={() => setOpen(false)}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  </>;
}
