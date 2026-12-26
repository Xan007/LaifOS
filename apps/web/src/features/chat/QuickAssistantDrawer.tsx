import { createPortal } from 'react-dom';
import { useEffect, type ComponentProps } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useBackHandler } from '../../lib/navigation-history';
import { useIsDesktop } from '../../components/layout/FocusWorkspaceLayout';
import { IconButton } from '../../components/ui/Controls';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { springs } from '../../lib/motion';
import { useViewportState } from '../shell/hooks/useKeyboardVisible';
import { VaultChatView } from '../shell/viewModules';

type Props = ComponentProps<typeof VaultChatView> & {
  open: boolean; setOpen: (value: boolean) => void;
  expanded: boolean; expand: (value: boolean) => void;
};

export function QuickAssistantDrawer({open, setOpen, expanded, expand, ...props}: Props) {
  const desktop = useIsDesktop();
  const wide = desktop && expanded;
  const viewport = useViewportState();
  const close = () => { setOpen(false); expand(false); };
  useBackHandler(open, close, 'quick-assistant');
  useEffect(() => {
    if (!open) return;
    const full = !desktop || expanded;
    const root = document.getElementById('root');
    const previous = document.body.style.overflow;
    if (full) {
      document.body.style.overflow = 'hidden';
      if (root) root.inert = true;
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      if (document.querySelector('.quick-panel [data-history]') && !wide) return;
      close();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (full) {
        document.body.style.overflow = previous;
        if (root) root.inert = false;
      }
    };
  }, [open, desktop, expanded]);
  return createPortal(<AnimatePresence>
    {open && <motion.aside layout="position" aria-label="Asistente" initial={desktop ? {x: '100%'} : {y: '100%'}}
      animate={{x:0,y:0}} exit={desktop ? {x:'100%'} : {y:'100%'}} transition={springs.sheet}
      style={!desktop && viewport.height ? {height:viewport.height, top:viewport.offsetTop} : undefined}
      className={'quick-panel fixed top-0 right-0 z-[120] flex h-dvh w-full overflow-hidden border-l border-[var(--line)] bg-[var(--bg-canvas)] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-[var(--ink)] ' + (wide ? 'md:px-6' : 'md:w-[400px]')}>
      <LoadSurface kind="chat" loading={props.chat.loading} failed={props.chat.loadFailed}>
        <VaultChatView {...props} compact={!wide} wide={wide}
          onOpenJournalEntry={id => {close(); props.onOpenJournalEntry(id);}}
          onOpenSettings={() => {close(); props.onOpenSettings();}}
          headerActions={<>
            {desktop && <IconButton aria-label={wide ? 'Acoplar' : 'Expandir'} title={wide ? 'Acoplar' : 'Expandir'}
              onClick={() => expand(!expanded)}>{wide ? <Minimize2/> : <Maximize2/>}</IconButton>}
            <IconButton aria-label="Cerrar asistente" onClick={close}><X/></IconButton>
          </>}/>
      </LoadSurface>
    </motion.aside>}
  </AnimatePresence>,document.body);
}
