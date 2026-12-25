import { useState } from 'react';
import { ChevronDown, ExternalLink, RotateCw } from 'lucide-react';
import { Skeleton } from '../../components/ui/Skeleton';
import { useDelayedLoading } from '../../components/ui/hooks/useDelayedLoading';
import { Button } from './Controls';
import { matches } from './market';
import { storeName } from './Product';
import { useCurrency } from './currency';
import { labels, type Parcel } from './types';
import type { ShoppingItem } from '@laifos/core';
import type { groupPromos } from './presentation';
export function Offers({
  offers,
  items,
  loading = false,
  offline,
  reason,
  retry,
}: {
  offers: ReturnType<typeof groupPromos>;
  items: ShoppingItem[];
  loading?: boolean;
  offline: boolean;
  reason?: string;
  retry?: () => void;
}) {
  const [future, toggle] = useState(false);
  const showSkeleton = useDelayedLoading(loading && offers.length === 0, { showDelayMs: 120, minDisplayMs: 220 });
  return (
    <>
      <div className="bar">
        <h3>{future ? 'Esta semana' : 'Hoy'}</h3>
        <Button className="future" aria-pressed={future} onClick={() => toggle(!future)}>
          Próximos días
          <ChevronDown size={15} />
        </Button>
      </div>
      {(offline || reason) && (
        <div className="bar offers-status">
          <small>{reason || 'No se pudo consultar el Worker. Mostrando calendario local.'}</small>
          {retry && (
            <Button className="review" onClick={retry}>
              <RotateCw size={14} />
              Reintentar
            </Button>
          )}
        </div>
      )}
      {showSkeleton ? (
        <Skeleton kind="offers" immediate label="Consultando ofertas…" />
      ) : (
        <>
          {!offers.some((x) => x.active) && <p>Sin ofertas para hoy.</p>}
          {offers
            .filter((p) => p.active || future)
            .map((p, i) => (
              <div className="line" key={i}>
                <div>
                  <small>
                    {p.date} {p.sourceChannel && p.sourceChannel !== 'Ejemplo' && <span>{p.sourceChannel}</span>}
                  </small>
                  <strong>{p.title}</strong>
                  <small>{matches(p, items).join(', ')}</small>
                </div>
                {p.postUrl && /^https:\/\/t\.me\/\w+\/\d+$/.test(p.postUrl) && (
                  <a href={p.postUrl} rel="noreferrer" target="_blank" aria-label="Ver publicación">
                    <ExternalLink size={16} />
                  </a>
                )}
              </div>
            ))}
        </>
      )}
      <small>Confirma la vigencia y las condiciones en tienda.</small>
    </>
  );
}
const actions = {
  add_items: 'Aplicar a mi lista',
  replace_list: 'Reemplazar toda la lista',
  save_group: 'Crear grupo',
  update_prices: 'Actualizar precios web',
};
export function Inbox({ parcel, process }: { parcel: Parcel; process: (p: Parcel, apply: boolean) => void }) {
  const fx = useCurrency();
  const { money } = fx;
  const p = parcel.payload;
  return (
    <>
      <div className="fields">
        <h3>{p.groupName ?? actions[p.action]}</h3>
        {p.note && <p>{p.note}</p>}
        {p.budgetCop != null && <p>Tope propuesto {money(p.budgetCop)}</p>}
        <div>
          {p.items.map((x, i) => (
            <div className="line" key={i}>
              <div>
                <strong>{x.name}</strong>
                <small>
                  {x.quantity} {x.unit}
                  <span>{labels[x.aisle]}</span>
                  {x.store && storeName[x.store]} {x.ean}
                </small>
                {x.note && <small>{x.note}</small>}
                {x.lowSodiumSwap && <small>Alternativa: {x.lowSodiumSwap}</small>}
              </div>
              {money(x.estimatedPriceCop)}
            </div>
          ))}
        </div>
        <Button onClick={() => process(parcel, false)}>Descartar</Button>
      </div>
      <Button variant="primary" onClick={() => process(parcel, true)}>
        {actions[p.action]}
      </Button>
    </>
  );
}
