import { Skeleton } from '../../components/ui/Skeleton';
import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useState,
  useRef,
  useLayoutEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { BookOpen, ChevronLeft, Images, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { FocusScope } from '../../components/ui/FocusScope';
import { ModalLayerBoundary } from '../../components/ui/Modal';
import { useBodyScrollLock } from '../../components/ui/hooks/useBodyScrollLock';
import { useBackHandler } from '../../lib/navigation-history';
import type { Plan, Tasks } from '../plans/types';
import './album.css';
import './paper.css';
import './collection.css';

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
const Open = createContext<((page: Page, planId?: string) => void) | null>(null);
export function useOpenAlbum() {
  return useContext(Open);
}

export function AlbumLink({ page, planId, children }: { page: Page; planId?: string; children?: ReactNode }) {
  const open = useOpenAlbum();
  const Icon = page === 'room' ? Images : BookOpen;
  if (!open) return null;
  return (
    <button type="button" className="memory-link" onClick={() => open(page, planId)}>
      {children ?? (
        <>
          <Icon size={16} />
          {labels[page]}
        </>
      )}
    </button>
  );
}
export function Album({ children, data, initial }: { children: ReactNode; data: () => AlbumData; initial?: Page }) {
  const [page, set] = useState(initial);
  const [planId, selectPlan] = useState<string>();
  const open = useCallback((next: Page, id?: string) => {
    selectPlan(id);
    set(next);
  }, []);
  const close = () => set(undefined);
  const back = () => (page === 'room' ? close() : set('room'));
  useBodyScrollLock(!!page);
  useBackHandler(!!page, close);
  useBackHandler(!!page && page !== 'room', () => set('room'));
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!panel.current) return;
    panel.current.scrollTop = 0;
    panel.current.querySelector('h2')?.focus({ preventScroll: true });
  }, [page]);
  const content = page ? data() : null;
  return (
    <Open.Provider value={open}>
      {children}
      {page &&
        content &&
        typeof document !== 'undefined' &&
        createPortal(
          <ModalLayerBoundary zIndex={96}>
            <FocusScope onClose={back}>
              <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={labels[page]}
                className="memory collection-screen"
                data-page={page}
              >
                <div className="collection-view">
                  <header>
                    {page !== 'room' && (
                      <button aria-label="Mi colección" onClick={() => set('room')}>
                        <ChevronLeft size={20} />
                      </button>
                    )}
                    <h2 tabIndex={-1}>{labels[page]}</h2>
                    <button aria-label="Cerrar" onClick={close}>
                      <X size={18} />
                    </button>
                  </header>
                  <div className="collection-content" key={page}>
                    <Suspense fallback={<Skeleton kind="media" label="Abriendo colección" />}>
                      <Pages
                        data={{
                          ...content,
                          visit: (where, id) => {
                            close();
                            content.visit(where, id);
                          },
                        }}
                        page={page}
                        planId={planId}
                        open={open}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            </FocusScope>
          </ModalLayerBoundary>,
          document.body,
        )}
    </Open.Provider>
  );
}
