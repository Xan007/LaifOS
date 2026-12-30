import { createContext, lazy, Suspense, useContext, useState, useRef, useLayoutEffect, type ReactNode } from 'react';
import { BookOpen, ChevronLeft, House, X } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import type { Plan, Tasks } from '../plans/types';
import './album.css';
import './paper.css';

const Pages = lazy(() => import('./Pages'));
const labels = {
  room: 'Mi colección',
  plans: 'Mi álbum',
  stack: 'Mi álbum',
  jar: 'Mis papelitos',
  journal: 'Recuerdos',
};
export type Page = keyof typeof labels;
export type AlbumData = {
  plans: Plan[];
  tasks: Tasks;
  entries: { id: string; title: string; day: string }[];
  visit: (where: 'trees' | 'moves' | 'journal' | 'plans', id?: string) => void;
  leaves: number;
};
const Open = createContext<((page: Page) => void) | null>(null);
export function AlbumLink({ page, children }: { page: Page; children?: ReactNode }) {
  const open = useContext(Open);
  const Icon = page === 'room' ? House : BookOpen;
  if (!open) return null;
  return (
    <button type="button" className="memory-link" onClick={() => open(page)}>
      {children ?? (
        <>
          <Icon size={16} />
          {labels[page]}
        </>
      )}
    </button>
  );
}
export function Album({
  children,
  data,
  initial,
}: {
  children: ReactNode;
  data: () => AlbumData;
  initial?: Page;
}) {
  const [page, set] = useState(initial);
  const close = () => set(undefined);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const container = panel.current?.closest<HTMLElement>('[role="dialog"]');
    if (container) container.scrollTop=0;
  }, [page]);
  const content = page ? data() : null;
  return (
    <Open.Provider value={set}>
      {children}
      {page && content && (
        <Modal open size="lg" label={labels[page]} onClose={close}>
          <div ref={panel} className="memory collection-view">
            <header>
              {page !== 'room' && (
                <button aria-label="Mi colección" onClick={() => set('room')}>
                  <ChevronLeft size={20} />
                </button>
              )}
              <h2>{labels[page]}</h2>
              <button aria-label="Cerrar" onClick={close}>
                <X size={18} />
              </button>
            </header>
            <Suspense fallback={<p>Abriendo…</p>}>
              <Pages
                key={page}
                data={{
                  ...content,
                  visit: (where, id) => {
                    close();
                    content.visit(where, id);
                  },
                }}
                page={page}
                open={set}
              />
            </Suspense>
          </div>
        </Modal>
      )}
    </Open.Provider>
  );
}
