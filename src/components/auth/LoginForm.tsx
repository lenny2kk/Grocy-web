import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Notice } from '../ui/Notice';
import { useAuth } from '../../contexts/AuthContext';

interface LoginFormProps {
  onSwitchToRegister: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onSwitchToRegister }) => {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Proszę wypełnić wszystkie pola.');
      return;
    }

    setIsLoading(true);
    try {
      await signIn(email, password);
    } catch (err) {
      console.error('Login error:', err);
      const firebaseError = err as { code?: string; message?: string };
      switch (firebaseError.code) {
        case 'auth/invalid-email':
          setError('Niepoprawny format adresu e-mail.');
          break;
        case 'auth/user-disabled':
          setError('To konto zostało zablokowane.');
          break;
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          setError('Nieprawidłowy e-mail lub hasło.');
          break;
        case 'auth/too-many-requests':
          setError('Zbyt wiele nieudanych prób. Spróbuj ponownie później.');
          break;
        default:
          setError(firebaseError.message || 'Wystąpił błąd logowania.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && <Notice tone="error" compact>{error}</Notice>}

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

      <div>
        <label htmlFor="password" className="field-label">
          Hasło
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
          placeholder="••••••••"
          className="field py-2.5"
          required
        />
      </div>

      <button type="submit" disabled={isLoading} className="btn-primary w-full py-3">
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Logowanie…
          </>
        ) : (
          'Zaloguj się'
        )}
      </button>

      <p className="text-center text-sm text-ink-soft">
        Nie masz jeszcze konta?{' '}
        <button
          type="button"
          onClick={onSwitchToRegister}
          disabled={isLoading}
          className="cursor-pointer font-semibold text-basil underline-offset-4 hover:underline"
        >
          Zarejestruj się
        </button>
      </p>
    </form>
  );
};
