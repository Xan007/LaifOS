import { allowedUpload } from '../../../lib/mediaSafety';
import { useEffect, useRef, useState } from 'react';
import { optimizeLocalImageToDataUrl } from '../../../lib/mediaApi';
import type { MediaSelection } from '../types';

export function useLocalMedia(
  open: boolean,
  mode: string,
  onSelect: (payload: MediaSelection) => void,
  onClose: () => void,
  optimize = false,
) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const reader = useRef<FileReader | null>(null);
  useEffect(() => () => reader.current?.abort(), [open, mode]);

  const handleLocalFile = (file: File | undefined) => {
    if (!file) return;
    if (!allowedUpload(file)) {
      setUploadError('Elige una imagen o GIF válido.');
      return;
    }
    setUploadError(null);

    if (optimize) {
      void optimizeLocalImageToDataUrl(file)
        .then((url) => {
          onSelect({ url, label: file.name.replace(/\.[^.]+$/, ''), source: 'local' });
          onClose();
        })
        .catch((err: unknown) => {
          setUploadError(err instanceof Error ? err.message : 'No se pudo procesar el archivo.');
        });
      return;
    }

    reader.current?.abort();
    const upload = new FileReader();
    reader.current = upload;
    upload.onerror = () => setUploadError('No se pudo leer el archivo.');
    upload.onload = () => {
      if (typeof upload.result !== 'string') return;
      onSelect({
        url: upload.result,
        label: file.name.replace(/\.[^.]+$/, ''),
        source: 'local',
      });
      onClose();
    };
    upload.readAsDataURL(file);
  };

  return { uploadError, setUploadError, handleLocalFile };
}
