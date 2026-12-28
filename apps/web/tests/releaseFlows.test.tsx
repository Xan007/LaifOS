// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS, cookProgressKey, shoppingGroupSchema, shoppingListSchema,
  shoppingPreferencesSchema, workoutSessionSchema,
} from '@laifos/core';
import { TrainingHistorySheet } from '../src/features/training/TrainingHistorySheet';
import { RestTimerPill } from '../src/features/training/RestTimerPill';
import { ShoppingConfirmSheets } from '../src/features/compras/ShoppingConfirmSheets';
import { groupEstimate, missingLabel } from '../src/features/compras/pricing';
import { Budget } from '../src/features/compras/Budget';
import { savedScale, scaledRecipe } from '../src/features/compras/cook/cookScale';
import { FirstBackup } from '../src/features/vault/screens/FirstBackup';
import { QuickTodo } from '../src/features/today/QuickTodo';
import { PinnedHabits } from '../src/features/today/PinnedHabits';
import { sealedMessage } from '../src/features/shell/VaultNotices';
import { SecuritySection } from '../src/features/settings/SecuritySection';

vi.mock('../src/features/settings/PasskeyToggleRow', () => ({ PasskeyToggleRow: () => null }));
const noop = () => {};
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches:false, addEventListener:noop, removeEventListener:noop,
    addListener:noop, removeListener:noop }));
  vi.spyOn(HTMLElement.prototype,'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function render(node: ReactNode) { await act(async () => root.render(node)); }
function button(name: string) {
  const target = Array.from(document.querySelectorAll('button')).find(b =>
    b.getAttribute('aria-label') === name || b.textContent?.trim() === name);
  if (!target) throw new Error('Missing button ' + name);
  return target;
}
async function click(name:string) {
  await act(async () => { const b = button(name); b.focus(); b.click(); });
}
async function input(el:HTMLInputElement, value:string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,value);
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
}

it.each(['Cancelar','Escape','Borrar sesión'])('E1 restores focus after %s', async action => {
  const errors = vi.spyOn(console,'error');
  const now = new Date().toISOString();
  const session = workoutSessionSchema.parse({id:'session', templateName:'Circuito', templateId:'routine',
    startedAt:now, finishedAt:now, updatedAt:now, warmedUp:true, entries:[]});
  function History() {
    const [sessions, setSessions] = useState([session]);
    return <TrainingHistorySheet sessions={sessions} onDeleteSession={()=>setSessions([])} onClose={noop}/>;
  }
  await render(<History/>);
  const trigger = button('Borrar sesión Circuito');
  await click('Borrar sesión Circuito');
  expect(document.querySelectorAll('[role=dialog]')).toHaveLength(2);
  if (action === 'Escape') await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',cancelable:true}));
  });
  else await click(action);
  expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1);
  expect(trigger.isConnected).toBe(action !== 'Borrar sesión');
  expect(document.activeElement).toBe(trigger.isConnected ? trigger : button('Cerrar'));
  expect(errors).not.toHaveBeenCalled();
});

const items = [
  {id:'a',name:'Avena',quantity:2,inCart:true,estimatedPriceCop:9000},
  {id:'b',name:'Arroz',quantity:1,inCart:true},
];
const recipe = shoppingGroupSchema.parse({id:'sample',name:'Receta',kind:'recipe',updatedAt:new Date().toISOString(),
  items,steps:[{id:'step',text:'Medir',ingredients:['2 tazas']}]});
const controls = {
  data:{list:shoppingListSchema.parse({id:'list',items}),book:[],groups:[]},
  prefs:shoppingPreferencesSchema.parse({}),save:vi.fn(async()=>true),
};

it.each([1,2,4])('C1 keeps scale %i across resume without compounding', scale => {
  localStorage.setItem(cookProgressKey(recipe.id),JSON.stringify({scale,step:1}));
  for (const factor of [scale,savedScale(recipe.id)]) {
    const copy = scaledRecipe(recipe,factor);
    expect(copy.items.map(x=>x.quantity)).toEqual([2*scale,scale]);
    expect(copy.steps?.[0].ingredients).toEqual([2*scale+' tazas']);
  }
  expect(recipe.items[0].quantity).toBe(2);
});

it('C2 keeps a partial decision until prices are complete',async()=>{
  expect(groupEstimate(recipe,[],[],n=>'$'+n)).toBe('~$18000 (falta 1 precio)');
  expect(missingLabel(2)).toBe('Faltan 2 precios');
  await render(<ShoppingConfirmSheets controls={controls} panel="Finalizar compra" name=""
    rename={noop} close={noop} notify={noop} exitStore={noop}/>);
  expect(document.body.textContent).toContain('Subtotal conocido: $18.000. Falta 1 precio');
  expect(button('Completar precios')).toBeTruthy();
  expect(button('Finalizar con total parcial')).toBeTruthy();
  await click('Completar precios');
  const priceInput = document.querySelector<HTMLInputElement>('input[placeholder="Sin precio"]')!;
  expect(document.activeElement).toBe(priceInput);
  await input(priceInput,'2000');
  expect(document.body.textContent).toContain('2 productos por $20.000');
  await click('Confirmar compra');
  expect(controls.save).toHaveBeenCalledOnce();
});

it('C3 retains negatives and formats valid amounts', async()=>{
  await render(<Budget {...controls} store={false}/>);
  await click('Editar presupuesto');
  const field = document.querySelector('input')!;
  await input(field,'-100');
  expect(field.value).toBe('-100');
  expect(button('Guardar').disabled).toBe(true);
  expect(document.body.textContent).toContain('El presupuesto debe ser $0 o mayor');
  for (const value of ['0','9999999']) {
    await input(field,value);
    expect(field.value).toBe(value==='0'?'0':'9.999.999');
    expect(button('Guardar').disabled).toBe(false);
  }
});

it('E2 paused rest names the actual exercise without promising autoplay',async()=>{
  await render(<RestTimerPill remaining={90} total={90} paused autoFlow hint="Flexiones inclinadas"
    onAdjust={noop} onSkip={noop}/>);
  expect(document.body.textContent).toContain('Descanso en pausa — reanuda para seguir con Flexiones inclinadas');
  expect(document.body.textContent).not.toContain('arranca solo');
});

it('A1 offers both exits and H1 links directly to creation',async()=>{
  const enter=vi.fn(), create=vi.fn();
  await render(<FirstBackup backup={vi.fn()} enter={enter}/>);
  expect(button('Guardar primera copia (.laifos)')).toBeTruthy();
  await click('Entrar ahora');
  expect(enter).toHaveBeenCalledOnce();
  await render(<><QuickTodo write={vi.fn()}/><PinnedHabits pinnedHabits={[]} onLogPositive={noop}
    onLogNegative={noop} onCreateHabit={create} onOpenHabits={noop} onInspectHabit={noop}/></>);
  await click('+ Apuntar pendiente');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Pendiente de hoy');
  await click('Crear primer hábito');
  expect(create).toHaveBeenCalledOnce();
});

it('T1 and T2 use plain, accurate Spanish', async()=>{
  const message = (todos:number)=>sealedMessage({todos,journalEntries:0,habitNotes:0});
  expect(message(1)).toBe('Se añadió 1 pendiente');
  expect(message(2)).toBe('Se añadieron 2 pendientes');
  await render(<SecuritySection settings={DEFAULT_USER_SETTINGS} onSaveSettings={vi.fn()} onLockVault={noop}
    onChangePassword={vi.fn()} onExportBackup={vi.fn()} onImportBackup={vi.fn()}/>);
  expect(document.body.textContent).toContain('Segundo factor en preparación');
  expect(document.body.textContent).toContain('bloqueo biométrico');
  expect(document.body.textContent).not.toMatch(/RFC 6238|@laifos/);
});
