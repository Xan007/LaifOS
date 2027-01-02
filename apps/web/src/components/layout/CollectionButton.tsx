import { Images } from 'lucide-react';
import { useOpenAlbum } from '../../features/album/AlbumContext';
import { IconButton } from '../ui/Controls';

export function CollectionButton() {
  const open = useOpenAlbum();
  if (!open) return null;
  return (
    <IconButton aria-label="Mi colección" title="Mi colección" onClick={() => open('room')}
      className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-xl text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] md:size-9 xl:w-auto xl:px-2">
      <Images size={17} />
      <span className="hidden text-xs xl:inline">Mi colección</span>
    </IconButton>
  );
}
