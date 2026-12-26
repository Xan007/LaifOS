import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import type { PriceBookEntry, ShoppingItem } from '@laifos/core';
import { EASE_EDITORIAL } from '../../lib/motion';
import { Button, Input, Measure } from './Controls';
import { allowedUnitsForItem } from './presentation';
import { verdicts } from './types';

export function ProductMoreDetails({
  open,
  onToggle,
  name,
  aisle,
  unit,
  chooseUnit,
  size,
  setSize,
  web,
  setWeb,
  plu,
  setPlu,
  sodium,
  setSodium,
  verdict,
  nutrition,
  priceHistory,
  currencyCode,
  formatDraft,
  money,
  onScan,
  onCompare,
}: {
  open: boolean;
  onToggle: () => void;
  name: string;
  aisle: PriceBookEntry['aisle'];
  unit: PriceBookEntry['unit'];
  chooseUnit: (u: PriceBookEntry['unit']) => void;
  size: string;
  setSize: (s: string) => void;
  web: string;
  setWeb: (s: string) => void;
  plu: string;
  setPlu: (s: string) => void;
  sodium: string;
  setSodium: (s: string) => void;
  verdict: 'good' | 'watch' | 'avoid' | 'unknown';
  nutrition?: ShoppingItem['nutrition'];
  priceHistory: PriceBookEntry['priceHistory'];
  currencyCode: string;
  formatDraft: (raw: string) => string;
  money: (v?: number) => string;
  onScan: () => void;
  onCompare?: () => void;
}) {
  const reduced = useReducedMotion();

  return (
    <div className="more-details-wrap">
      <button
        type="button"
        className="more-details-toggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span>{open ? 'Ocultar detalles' : '+ Más detalles'}</span>
        <ChevronDown size={15} className={open ? 'rotate-180' : ''} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="product-more-details"
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.2, ease: EASE_EDITORIAL }}
            className="more-details-body"
          >
            <Measure
              label="Tamaño del paquete"
              placeholder="Ej. 250"
              value={size}
              change={setSize}
              unit={unit}
              choose={chooseUnit}
              options={allowedUnitsForItem({ name, aisle, unit })}
            />

            <div className="price-pair">
              <label>
                Precio web ({currencyCode})
                <Input
                  placeholder="Opcional"
                  inputMode="numeric"
                  maxLength={16}
                  value={web}
                  onChange={(e) => setWeb(formatDraft(e.target.value))}
                />
              </label>
              <label>
                Código PLU
                <Input
                  placeholder="Ej. 210488"
                  inputMode="numeric"
                  maxLength={32}
                  value={plu}
                  onChange={(e) => setPlu(e.target.value)}
                />
              </label>
            </div>

            {!!priceHistory.length && (
              <section className="more-details-section">
                <h3>Historial de precios</h3>
                {[...priceHistory].reverse().map((x, i) => (
                  <div className="history-line" key={i}>
                    <time>
                      {new Date(x.date).toLocaleDateString('es-CO', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </time>
                    <span>{x.source === 'store' ? 'Tienda' : 'Referencia'}</span>
                    <strong>{money(x.priceCop)}</strong>
                  </div>
                ))}
              </section>
            )}

            <section className="more-details-section">
              <h3>
                Nutrición{' '}
                {verdict !== 'unknown' && <span className={'sodium ' + verdict}>{verdicts[verdict]}</span>}
              </h3>
              <label>
                Sodio en mg por 100 g
                <Input
                  inputMode="decimal"
                  placeholder="Sin datos"
                  value={sodium}
                  onChange={(e) => setSodium(e.target.value)}
                />
              </label>
              <div className="bar">
                <Button className="review" onClick={onScan}>
                  Escanear etiqueta
                </Button>
                {onCompare && (
                  <Button className="review" onClick={onCompare}>
                    Comparar con otro
                  </Button>
                )}
              </div>
              {nutrition && (
                <dl>
                  {(
                    [
                      ['Sodio por porción', nutrition.sodiumMgPerServing, 'mg'],
                      ['Azúcares por 100 g', nutrition.sugarsGPer100g, 'g'],
                      ['Grasa saturada por 100 g', nutrition.saturatedFatGPer100g, 'g'],
                      ['Grupo NOVA', nutrition.novaGroup],
                      ['Nutri-Score', nutrition.nutriScore?.toUpperCase()],
                    ] as const
                  ).map(
                    ([label, v, u]) =>
                      v != null && (
                        <div className="line" key={label}>
                          <dt>{label}</dt>
                          <dd>
                            {v} {u}
                          </dd>
                        </div>
                      ),
                  )}
                </dl>
              )}
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
