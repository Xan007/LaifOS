import { Modal } from './Modal';
import { Skeleton } from './Skeleton';
import { lazy, Suspense, useEffect, useState } from 'react';
import type { MediaSelection } from './types';

export type MediaPickerMode = 'cover' | 'sticker' | 'inline-image' | 'inline-gif';
export type MediaPickerTab = 'unsplash' | 'klipy' | 'upload';

export interface MediaPickerModalProps {
  portalTarget?: HTMLElement | null;
  open: boolean;
  mode: MediaPickerMode;
  defaultTab?: MediaPickerTab;
  onSelect: (payload: MediaSelection) => void;
  onClose: () => void;
}

const MediaPicker = lazy(() => import('./MediaPicker'));

export function MediaPickerModal(props: MediaPickerModalProps) {
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (props.open) setVisited(true);
  }, [props.open]);
  if (!visited && !props.open) return null;
  return (
    <Suspense fallback={
      <Modal open={props.open} onClose={props.onClose} portalTarget={props.portalTarget} size="lg" label="Multimedia">
        <Skeleton kind="media" />
      </Modal>
    }>
      <MediaPicker {...props} />
    </Suspense>
  );
}
