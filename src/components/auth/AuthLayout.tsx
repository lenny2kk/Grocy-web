import React from 'react';
import { StockGauge, getStockTone } from '../ui/StockGauge';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
}

const SAMPLE_SHELF = [
  { name: 'Mleko', quantity: 1, minQuantity: 2, unit: 'l' },
  { name: 'Ryż', quantity: 3, minQuantity: 1, unit: 'kg' },
  { name: 'Jajka', quantity: 0, minQuantity: 6, unit: 'szt.' },
  { name: 'Passata', quantity: 4, minQuantity: 2, unit: 'opak.' },
];

const TONE_TEXT = {
  ok: '',
  low: 'Kończy się',
  out: 'Brak',
} as const;

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_420px] lg:gap-20">
        {/* Intro – tylko na dużych ekranach pokazuje „półkę” z przykładowymi produktami */}
        <section className="hidden lg:block">
          <p className="font-display text-[56px] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink">GrocyWeb</p>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
            Wiesz, czego brakuje w domu, zanim staniesz przed półką w sklepie. Spiżarnia, lista zakupów i przepisy
            wspólne dla całej rodziny.
          </p>

          <ul className="mt-10 max-w-md space-y-5" aria-label="Przykładowa spiżarnia">
            {SAMPLE_SHELF.map((item) => {
              const tone = getStockTone(item.quantity, item.minQuantity);
              return (
                <li key={item.name}>
                  <div className="mb-2 flex items-baseline justify-between text-[15px]">
                    <span className="font-semibold text-ink">{item.name}</span>
                    <span
                      className={`text-[13px] font-semibold ${
                        tone === 'out' ? 'text-tomato' : tone === 'low' ? 'text-mustard' : 'text-ink-faint'
                      }`}
                    >
                      {TONE_TEXT[tone] || `${item.quantity} ${item.unit}`}
                    </span>
                  </div>
                  <StockGauge quantity={item.quantity} minQuantity={item.minQuantity} />
                </li>
              );
            })}
          </ul>
        </section>

        {/* Formularz */}
        <section className="mx-auto w-full max-w-md lg:max-w-none">
          <div className="mb-8 lg:hidden">
            <p className="font-display text-4xl font-extrabold tracking-[-0.04em] text-ink">GrocyWeb</p>
            <p className="mt-2 text-[15px] text-ink-soft">{subtitle}</p>
          </div>

          <div className="panel p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold tracking-[-0.02em]">{title}</h1>
            <p className="mb-6 mt-1 hidden text-sm text-ink-soft lg:block">{subtitle}</p>
            <div className="mt-6 lg:mt-0">{children}</div>
          </div>
        </section>
      </div>
    </div>
  );
};
