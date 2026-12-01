import React from 'react';

export type StockTone = 'ok' | 'low' | 'out';

export const getStockTone = (quantity: number, minQuantity: number): StockTone => {
  if (quantity <= 0) return 'out';
  if (quantity <= minQuantity) return 'low';
  return 'ok';
};

const FILL: Record<StockTone, string> = {
  ok: 'bg-basil',
  low: 'bg-mustard-bar',
  out: 'bg-tomato-bar',
};

interface StockGaugeProps {
  quantity: number;
  minQuantity: number;
}

/**
 * Pasek „poziomu w słoiku”. Gdy ustawione jest minimum, znacznik stoi w połowie paska,
 * więc od razu widać, ile zostało do progu ostrzeżenia.
 */
export const StockGauge: React.FC<StockGaugeProps> = ({ quantity, minQuantity }) => {
  const tone = getStockTone(quantity, minQuantity);
  const scale = minQuantity > 0 ? minQuantity * 2 : Math.max(quantity, 1);
  const fill = Math.max(0, Math.min(quantity / scale, 1));

  return (
    <div className="relative h-2 w-full rounded-full bg-line-track" aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${FILL[tone]}`}
        style={{ width: `${fill * 100}%` }}
      />
      {minQuantity > 0 && (
        <span className="absolute -top-1 left-1/2 h-4 w-0.5 -translate-x-1/2 rounded-full bg-ink/35" />
      )}
    </div>
  );
};
