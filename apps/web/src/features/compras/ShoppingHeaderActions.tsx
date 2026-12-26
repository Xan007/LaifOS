import { useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import {
  Camera,
  Check,
  CheckCheck,
  Ellipsis,
  Inbox,
  Scale,
  ShoppingBasket,
  Tags,
  Trash2,
} from 'lucide-react';
import { useBackHandler } from '../../lib/navigation-history';
import { Button } from './Controls';

function ShoppingMenu({
  open,
  count,
  offers,
  cartCount,
  itemCount,
  onClearChecked,
}: {
  open: (name: string) => void;
  count: number;
  offers: number;
  cartCount: number;
  itemCount: number;
  onClearChecked?: () => void;
}) {
  const [shown, show] = useState(false);
  useBackHandler(shown, () => show(false));
  return (
    <Menu.Root modal={false} open={shown} onOpenChange={show}>
      <Menu.Trigger
        className="more"
        aria-label="Más opciones de compras"
        title={count ? 'Hay productos pendientes en Gemini' : 'Más opciones de compras'}
      >
        <Ellipsis size={20} />
        {!!count && <i aria-hidden />}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50" align="end" sideOffset={6}>
          <Menu.Popup className="shopping-menu">
            {!!count && (
              <Menu.Item onClick={() => open('Buzón de Gemini')}>
                <Inbox size={16} />
                Gemini <span>{count}</span>
              </Menu.Item>
            )}
            <Menu.Item onClick={() => open('Comparar productos')}>
              <Scale size={16} />
              Comparar precios
            </Menu.Item>
            <Menu.Item onClick={() => open('Ofertas')}>
              <Tags size={16} />
              Ofertas{!!offers && <span>{offers} hoy</span>}
            </Menu.Item>
            {cartCount > 0 && onClearChecked && (
              <Menu.Item onClick={onClearChecked}>
                <CheckCheck size={16} />
                Limpiar marcados
              </Menu.Item>
            )}
            {itemCount > 0 && (
              <Menu.Item className="menu-danger" onClick={() => open('Vaciar lista')}>
                <Trash2 size={16} />
                Vaciar lista
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ShoppingHeaderActions({
  store,
  toggle,
  open,
  count,
  offers,
  cartCount = 0,
  itemCount = 0,
  onClearChecked,
}: {
  store: boolean;
  toggle: (v: boolean) => void;
  open: (s: string) => void;
  count: number;
  offers: number;
  cartCount?: number;
  itemCount?: number;
  onClearChecked?: () => void;
}) {
  return (
    <div className="access flex items-center gap-1.5">
      {store ? (
        <>
          <Button title="Comparar precios" aria-label="Comparar precios" onClick={() => open('Comparar productos')}>
            <Scale size={17} />
          </Button>
          <Button title="Escanear etiqueta" aria-label="Cámara" onClick={() => open('Cámara')}>
            <Camera size={18} />
          </Button>
        </>
      ) : (
        <ShoppingMenu
          open={open}
          offers={offers}
          count={count}
          cartCount={cartCount}
          itemCount={itemCount}
          onClearChecked={onClearChecked}
        />
      )}
      <Button className="store-mode" aria-pressed={store} onClick={() => toggle(!store)}>
        {store ? <Check size={15} /> : <ShoppingBasket size={15} />}
        <span>En tienda</span>
      </Button>
    </div>
  );
}
