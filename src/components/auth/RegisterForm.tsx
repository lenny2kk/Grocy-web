import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Notice } from '../ui/Notice';
import { useAuth } from '../../contexts/AuthContext';

interface RegisterFormProps {
  onSwitchToLogin: () => void;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({ onSwitchToLogin }) => {
  const { signUp } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!displayName || !email || !password || !confirmPassword) {
      setError('Proszę wypełnić wszystkie pola.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Podane hasła nie są identyczne.');
      return;
    }

    if (password.length < 6) {
      setError('Hasło musi mieć co najmniej 6 znaków.');
      return;
    }

    setIsLoading(true);
    try {
      await signUp(email, password, displayName);
    } catch (err) {
      console.error('Registration error:', err);
      const firebaseError = err as { code?: string; message?: string };
      switch (firebaseError.code) {
        case 'auth/email-already-in-use':
          setError('Ten adres e-mail jest już zajęty.');
          break;
        case 'auth/invalid-email':
          setError('Niepoprawny format adresu e-mail.');
          break;
        case 'auth/operation-not-allowed':
          setError('Rejestracja jest wyłączona.');
          break;
        case 'auth/weak-password':
          setError('Hasło jest za słabe.');
          break;
        default:
          setError(firebaseError.message || 'Wystąpił błąd podczas rejestracji.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <Notice tone="error" compact>{error}</Notice>}

      <div>
        <label htmlFor="displayName" className="field-label">
          Imię
        </label>
        <input
          id="displayName"
          type="text"
          autoComplete="given-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={isLoading}
          placeholder="np. Jan"
          className="field py-2.5"
          required
        />
        <p className="mt-1.5 text-[13px] text-ink-faint">Tak podpiszemy produkty, które dodasz do listy rodzinnej.</p>
      </div>

      <div>
        <label htmlFor="email" className="field-label">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
          placeholder="twoj@email.com"
          className="field py-2.5"
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="field-label">
            Hasło
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLoading}
            placeholder="Min. 6 znaków"
            className="field py-2.5"
            required
          />
        </div>

        <div>
          <label htmlFor="confirmPassword" className="field-label">
            Powtórz hasło
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={isLoading}
            placeholder="Powtórz hasło"
            className="field py-2.5"
            required
          />
        </div>
      </div>

      <button type="submit" disabled={isLoading} className="btn-primary mt-2 w-full py-3">
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Tworzenie konta…
          </>
        ) : (
          'Załóż konto'
        )}
      </button>

      <p className="text-center text-sm text-ink-soft">
        Masz już konto?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          disabled={isLoading}
          className="cursor-pointer font-semibold text-basil underline-offset-4 hover:underline"
        >
          Zaloguj się
        </button>
      </p>
    </form>
  );
};
