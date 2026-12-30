// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FocusScope } from '../src/components/ui/FocusScope';
import { Button, IconButton } from '../src/components/ui/Controls';
import { Sheet } from '../src/components/ui/Sheet';
import { Modal, ModalLayerBoundary } from '../src/components/ui/Modal';
import { NavigationHistoryProvider, useNavigationHistory } from '../src/lib/navigation-history';

const noop = () => {};
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: noop,
    removeEventListener: noop,
    addListener: noop,
    removeListener: noop,
  }));
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(node: ReactNode) {
  await act(async () => root.render(node));
}

it('FocusScope preserves focus inside portaled listboxes and menus while trapping outside elements', async () => {
  const outside = document.body.appendChild(document.createElement('button'));
  outside.textContent = 'Outside';
  const listbox = document.body.appendChild(document.createElement('div'));
  listbox.setAttribute('role', 'listbox');
  const option = listbox.appendChild(document.createElement('button'));
  option.setAttribute('role', 'option');
  option.textContent = 'Option';

  await render(
    <FocusScope onClose={noop}>
      <button type="button">Inside</button>
    </FocusScope>,
  );
  const inside = document.body.querySelector<HTMLButtonElement>('.contents button')!;

  await act(async () => option.focus());
  expect(document.activeElement).toBe(option);

  await act(async () => outside.focus());
  expect(document.activeElement).toBe(inside);
});

it('Modal closes cleanly when clicking its IconButton X and restores focus without stale scopes', async () => {
  const opener = document.body.appendChild(document.createElement('button'));
  opener.textContent = 'Open';
  opener.focus();

  function Demo() {
    const [open, setOpen] = useState(true);
    return (
      <Modal open={open} onClose={() => setOpen(false)} label="Prueba">
        <IconButton variant="close" aria-label="Cerrar prueba" onClick={() => setOpen(false)}>
          X
        </IconButton>
      </Modal>
    );
  }

  await render(<Demo />);
  const closeBtn = document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar prueba"]');
  expect(closeBtn).toBeTruthy();

  await act(async () => {
    closeBtn!.click();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });

  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
});

it('nested sheets close one at a time and keep the parent locked and focused', async () => {
  function Demo() {
    const [open, setOpen] = useState(true);
    const [nested, setNested] = useState(false);
    return open && (
      <Sheet open label="Paso" onClose={() => setOpen(false)}>
        <button id="paint" onClick={() => setNested(true)}>Pintar</button>
        {nested && <Sheet open label="Lienzo" onClose={() => setNested(false)}>Contenido</Sheet>}
      </Sheet>
    );
  }
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  const overflow = document.body.style.overflow;
  await render(<Demo />);
  const trigger = document.getElementById('paint')!;
  await act(async () => {
    trigger.focus();
    trigger.click();
  });
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
  expect(dialogs).toHaveLength(2);
  expect(Number(dialogs[1].style.zIndex)).toBeGreaterThan(Number(dialogs[0].style.zIndex));
  for (const dialog of dialogs) {
    expect(dialog.querySelector('h2')?.textContent).toBe(dialog.getAttribute('aria-label'));
    expect(dialog.querySelectorAll('button[aria-label="Cerrar"]')).toHaveLength(1);
  }
  await act(async () => { trigger.focus(); });
  expect(dialogs[1].contains(document.activeElement)).toBe(true);
  await act(async () => { escape(); });
  expect(document.activeElement).toBe(trigger);
  expect(document.body.style.overflow).toBe('hidden');
  await act(async () => { escape(); });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.body.style.overflow).toBe(overflow);
});

it('stacks regular sheets above a ModalLayerBoundary and supports danger footer buttons', async () => {
  await render(
    <ModalLayerBoundary zIndex={120}>
      <Sheet
        open
        label="Confirmar"
        onClose={noop}
        footer={(
          <div className="app-sheet-actions">
            <Button variant="quiet" onClick={noop}>Cancelar</Button>
            <Button variant="danger" onClick={noop}>Eliminar</Button>
          </div>
        )}
      >
        Contenido
      </Sheet>
    </ModalLayerBoundary>,
  );
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  expect(Number(dialog.style.zIndex)).toBeGreaterThan(120);
  expect(dialog.querySelector('footer.app-sheet-footer .app-sheet-actions')).toBeTruthy();
  expect(dialog.querySelector('button[data-variant="danger"]')?.textContent).toBe('Eliminar');
});

it('changing a sheet title across steps keeps a single navigation history layer', async () => {
  let navRef: ReturnType<typeof useNavigationHistory> = null;
  function Probe() {
    navRef = useNavigationHistory();
    const [step, setStep] = useState(1);
    const [open, setOpen] = useState(true);
    return (
      <Sheet open={open} label={step === 1 ? 'Paso uno' : 'Paso dos'} onClose={() => setOpen(false)}>
        <button id="next-step" type="button" onClick={() => setStep(2)}>Siguiente</button>
      </Sheet>
    );
  }
  await render(
    <NavigationHistoryProvider labLayers>
      <Probe />
    </NavigationHistoryProvider>,
  );
  expect(navRef?.getSnapshot().stack).toHaveLength(2);
  await act(async () => {
    document.getElementById('next-step')!.click();
  });
  expect(document.querySelector('[role="dialog"] h2')?.textContent).toBe('Paso dos');
  expect(navRef?.getSnapshot().stack).toHaveLength(2);
  await act(async () => {
    navRef?.handleBack();
  });
  expect(navRef?.getSnapshot().stack).toHaveLength(1);
});
