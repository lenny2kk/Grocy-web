import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface NoticeProps {
  tone: 'error' | 'success';
  title?: string;
  children?: React.ReactNode;
  /** Techniczny opis błędu – schowany pod „Szczegóły techniczne”. */
  details?: string | null;
  compact?: boolean;
}

export const Notice: React.FC<NoticeProps> = ({ tone, title, children, details, compact }) => {
  const isError = tone === 'error';
  const Icon = isError ? AlertTriangle : CheckCircle2;

  return (
    <div
      role={isError ? 'alert' : undefined}
      aria-live={isError ? undefined : 'polite'}
      className={`flex items-start gap-3 rounded-xl border text-sm ${compact ? 'p-3' : 'p-4'} ${
        isError ? 'border-tomato/20 bg-tomato-tint text-ink' : 'border-basil/20 bg-basil-tint text-ink'
      }`}
    >
      <Icon className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${isError ? 'text-tomato' : 'text-basil'}`} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed text-ink-soft">{children}</div>}
        {details && (
          <details className="pt-1">
            <summary className="cursor-pointer text-[13px] font-semibold text-ink-soft hover:text-ink">
              Szczegóły techniczne
            </summary>
            <p className="mt-2 break-all rounded-lg bg-surface/70 p-2 font-mono text-xs text-tomato">{details}</p>
          </details>
        )}
      </div>
    </div>
  );
};

/** Komunikat dla błędów połączenia z Firestore, wspólny dla wszystkich ekranów. */
export const DatabaseErrorNotice: React.FC<{ message: string }> = ({ message }) => (
  <Notice tone="error" title="Nie udało się wczytać danych" details={message}>
    Odśwież stronę. Jeśli problem wraca, sprawdź reguły bezpieczeństwa Firestore (plik <code>firestore.rules</code> w projekcie)
    albo przypisaną rodzinę w Ustawieniach.
  </Notice>
);
