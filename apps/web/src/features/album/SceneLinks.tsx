import { ChevronDown, Dumbbell, Trees } from 'lucide-react';
import type { AlbumData, Page } from './Album';
import { AlbumCover, JournalCover } from './BookCovers';
import { Jar } from './Jar';

type Props = {
  count: number;
  more: boolean;
  expand: (value: boolean) => void;
  open: (page: Page) => void;
  visit: AlbumData['visit'];
};

export function SceneLinks({ count, more, expand, open, visit }: Props) {
  return (
    <nav aria-label="Mi colección" className="scene-links">
      <button onClick={() => open('plans')}>
        <AlbumCover />
        Álbum
      </button>
      <button onClick={() => open('jar')}>
        <Jar count={count} />
        Papelitos
      </button>
      <button onClick={() => open('journal')}>
        <JournalCover />
        Diario
      </button>
      <button aria-expanded={more} onClick={() => expand(!more)}>
        <span className="more-symbol">
          <ChevronDown size={19} className={more ? 'rotate-180' : ''} />
        </span>
        {more ? 'Menos' : 'Más'}
      </button>
      {more && (
        <div className="extra-links">
          <button onClick={() => visit('moves')}>
            <Dumbbell size={21} />
            Entreno
          </button>
          <button onClick={() => visit('trees')}>
            <Trees size={21} />
            Hábitos
          </button>
        </div>
      )}
    </nav>
  );
}
