/** Jednostki dostępne w formularzach. */
export const UNITS = ['szt.', 'opak.', 'kg', 'g', 'l', 'ml'] as const;

/** Krok przycisków +/− zależny od jednostki: 1 szt., ale 0,1 kg albo 50 g. */
export const stepFor = (unit: string): number => {
  switch (unit) {
    case 'kg':
    case 'l':
      return 0.1;
    case 'g':
      return 50;
    case 'ml':
      return 100;
    default:
      return 1;
  }
};

/** Zaokrągla do 3 miejsc po przecinku, żeby uniknąć błędów typu 0.30000000000000004. */
export const roundQty = (n: number): number => Math.round(n * 1000) / 1000;

/** Formatuje ilość po polsku: 0,25 zamiast 0.25. */
export const formatQty = (n: number): string =>
  Number.isFinite(n) ? n.toLocaleString('pl-PL', { maximumFractionDigits: 3 }) : String(n);

/** Normalizuje nazwę do porównań: bez wielkości liter i nadmiarowych spacji. */
export const normalizeName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();
