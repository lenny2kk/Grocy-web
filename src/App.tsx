import { useAuth } from './contexts/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { AuthenticatedLayout } from './layouts/AuthenticatedLayout';
import { Loader2 } from 'lucide-react';

function App() {
  const { user, loading } = useAuth();

  // Loading screen
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper">
        <span className="font-display text-3xl font-extrabold tracking-[-0.03em] text-ink">GrocyWeb</span>
        <span className="flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin text-basil" aria-hidden="true" />
          Wczytywanie profilu…
        </span>
      </div>
    );
  }

  // Not logged in -> Show Auth screen
  if (!user) {
    return <AuthPage />;
  }

  // Logged in -> Show App panels layout
  return <AuthenticatedLayout />;
}

export default App;
