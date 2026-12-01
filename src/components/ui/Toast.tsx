import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface ToastOptions {
  message: string;
  tone?: 'info' | 'error';
  /** Np. „Cofnij”. Po kliknięciu komunikat znika. */
  action?: { label: string; onClick: () => void };
  /** Czas wyświetlania w ms (domyślnie 6 s, 8 s gdy jest akcja). */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

// Prosty globalny magazyn – komunikaty można wywołać z dowolnego komponentu bez providera.
let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
const emit = () => listeners.forEach((l) => l(items));

export const dismissToast = (id: number) => {
  items = items.filter((t) => t.id !== id);
  emit();
};

/** Czyści wszystkie komunikaty (przydatne w testach). */
export const clearToasts = () => {
  items = [];
  emit();
};

export const showToast = (options: ToastOptions): number => {
  const id = nextId++;
  items = [...items.slice(-2), { ...options, id }];
  emit();
  const duration = options.duration ?? (options.action ? 8000 : 6000);
  setTimeout(() => dismissToast(id), duration);
  return id;
};

/** Miejsce na komunikaty – renderowane raz, w głównym układzie aplikacji. */
export const ToastViewport: React.FC = () => {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
    >
      {list.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : undefined}
          className={`pointer-events-auto flex w-full max-w-md animate-sheetUp items-center gap-3 rounded-xl py-2.5 pl-4 pr-2 text-sm shadow-lg ${
            t.tone === 'error' ? 'bg-tomato text-white' : 'bg-ink text-white'
          }`}
        >
          <span className="min-w-0 flex-1 leading-snug">{t.message}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.onClick();
                dismissToast(t.id);
              }}
              className="shrink-0 cursor-pointer rounded-lg px-3 py-1.5 font-semibold text-[#9FE0BC] hover:bg-white/10"
            >
              {t.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Zamknij komunikat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
};

/** Tekst błędu do komunikatu. */
export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));
