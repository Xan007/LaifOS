import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import type { ComparisonEvaluation, DealStatus } from '@laifos/core';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { timing } from '../../lib/motion';
import { Button } from './Controls';
import { useCurrency } from './currency';
import { verdicts } from './types';

const DEAL_LABEL: Record<DealStatus, string> = {
  good_deal: 'Buena oferta',
  fair: 'Precio normal',
  expensive: 'Caro vs libro',
  unknown: 'Sin historial',
};

const BASE_TEXT = {
  '100g': 'Por 100 g',
  '100ml': 'Por 100 ml',
  und: 'Por unidad',
  paq: 'Por paquete',
};

export function CompareVerdict({
  result,
  onPick,
}: {
  result: ComparisonEvaluation;
  onPick: (id: string) => void;
}) {
  const { money } = useCurrency();
  const reduced = useReducedMotion();

  if (!result.candidates.length) return null;

  const hasNutrition = result.candidates.some(
    (c) =>
      c.nutrition?.sodiumMgPer100g != null ||
      c.nutrition?.proteinGPer100g != null ||
      c.nutrition?.sugarsGPer100g != null ||
      c.nutrition?.novaGroup != null,
  );
  const hasProteinPrice = result.candidates.some((c) => c.pricePer10gProteinCop != null);
  const hasHistory = result.candidates.some((c) => c.dealStatus !== 'unknown' || c.fakeDiscount);
  const colsStyle = {
    gridTemplateColumns: `minmax(88px, 1.1fr) repeat(${result.candidates.length}, minmax(0, 1fr))`,
  };

  return (
    <div className="compare-result">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={result.verdictTone + ':' + result.headline}
          className={'verdict-box tone-' + result.verdictTone}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={timing.quick}
          aria-live="polite"
        >
          <p className="verdict-headline">{result.headline}</p>
          {result.comparable && result.savingsCop != null && result.savingsCop > 0 && result.verdictTone === 'clear_winner' && (
            <div className="verdict-saving">
              <small>Ahorro estimado</small>
              <RollingNumber value={money(result.savingsCop)} ariaLabel={money(result.savingsCop)} />
            </div>
          )}
          {!!result.reasons.length && (
            <ul className="verdict-reasons">
              {result.reasons.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
          )}
        </motion.div>
      </AnimatePresence>

      {result.comparable && result.baseUnit && (
        <div className="compare-grid">
          <div className="compare-row compare-head" style={colsStyle}>
            <span />
            {result.candidates.map((c) => (
              <strong key={c.id} className={c.id === result.recommendedId ? 'winner' : ''}>
                {c.displayName}
              </strong>
            ))}
          </div>

          <div className="compare-row" style={colsStyle}>
            <span>{BASE_TEXT[result.baseUnit]}</span>
            {result.candidates.map((c) => (
              <strong key={c.id} className={c.id === result.cheapestId ? 'winner' : ''}>
                {money(c.pricePerBaseCop)}
              </strong>
            ))}
          </div>

          <div className="compare-row" style={colsStyle}>
            <span>Precio paquete</span>
            {result.candidates.map((c) => (
              <span key={c.id}>{money(c.priceCop)}</span>
            ))}
          </div>

          {hasHistory && (
            <div className="compare-row" style={colsStyle}>
              <span>Tu historial</span>
              {result.candidates.map((c) => (
                <span
                  key={c.id}
                  className={
                    c.fakeDiscount || c.dealStatus === 'expensive'
                      ? 'avoid'
                      : c.dealStatus === 'good_deal'
                        ? 'winner'
                        : ''
                  }
                >
                  {c.fakeDiscount ? 'Descuento engañoso' : DEAL_LABEL[c.dealStatus]}
                </span>
              ))}
            </div>
          )}

          {hasProteinPrice && (
            <div className="compare-row" style={colsStyle}>
              <span>Por 10 g prot.</span>
              {result.candidates.map((c) => (
                <span key={c.id}>{c.pricePer10gProteinCop != null ? money(c.pricePer10gProteinCop) : '—'}</span>
              ))}
            </div>
          )}

          {hasNutrition && (
            <>
              <div className="compare-row" style={colsStyle}>
                <span>Sodio / 100 g</span>
                {result.candidates.map((c) => (
                  <span
                    key={c.id}
                    className={
                      c.sodiumVerdict === 'avoid'
                        ? 'avoid'
                        : c.id === result.healthiestId
                          ? 'winner'
                          : ''
                    }
                  >
                    {c.nutrition?.sodiumMgPer100g != null ? `${c.nutrition.sodiumMgPer100g} mg` : '—'}
                    {c.sodiumVerdict !== 'unknown' && (
                      <small className={'sodium ' + c.sodiumVerdict}>{verdicts[c.sodiumVerdict]}</small>
                    )}
                  </span>
                ))}
              </div>
              {result.candidates.some((c) => c.nutrition?.sugarsGPer100g != null) && (
                <div className="compare-row" style={colsStyle}>
                  <span>Azúcares / 100 g</span>
                  {result.candidates.map((c) => (
                    <span key={c.id}>
                      {c.nutrition?.sugarsGPer100g != null ? `${c.nutrition.sugarsGPer100g} g` : '—'}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          <div
            className="compare-actions"
            style={{ gridTemplateColumns: `repeat(${result.candidates.length}, minmax(0, 1fr))` }}
          >
            {result.candidates.map((c, idx) => {
              const isWinner = c.id === result.recommendedId;
              return (
                <Button
                  key={c.id}
                  variant={isWinner ? 'primary' : undefined}
                  onClick={() => onPick(c.id)}
                >
                  {isWinner && <Check size={14} />}
                  Llevar {String.fromCharCode(65 + idx)}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
