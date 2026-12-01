import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { PantryDashboard } from '../components/pantry/PantryDashboard';
import { ShoppingListContainer } from '../components/shopping/ShoppingListContainer';
import { RecipeListContainer } from '../components/recipes/RecipeListContainer';
import { SettingsContainer } from '../components/settings/SettingsContainer';
import { ToastViewport } from '../components/ui/Toast';
import {
  LogOut,
  Refrigerator,
  ShoppingCart,
  BookOpen,
  Settings,
  type LucideIcon,
} from 'lucide-react';

type Tab = 'pantry' | 'shopping' | 'recipes' | 'settings';

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'pantry', label: 'Spiżarnia', icon: Refrigerator },
  { id: 'shopping', label: 'Zakupy', icon: ShoppingCart },
  { id: 'recipes', label: 'Przepisy', icon: BookOpen },
  { id: 'settings', label: 'Ustawienia', icon: Settings },
];

export const AuthenticatedLayout = () => {
  const { signOutUser } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('pantry');

  const handleSignOut = () => {
    signOutUser().catch((err: unknown) => {
      console.error('Signout error:', err);
    });
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'shopping':
        return <ShoppingListContainer />;
      case 'recipes':
        return <RecipeListContainer />;
      case 'settings':
        return <SettingsContainer />;
      case 'pantry':
      default:
        return <PantryDashboard />;
    }
  };

  return (
    <div className="relative flex h-screen h-[100dvh] flex-col overflow-hidden bg-paper text-ink">
      {/* Header */}
      <header className="z-40 shrink-0 border-b border-line bg-paper/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 px-4 sm:h-16 sm:px-6">
          <span className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-ink">GrocyWeb</span>

          {/* Desktop navigation */}
          <nav aria-label="Główna nawigacja" className="hidden h-full items-stretch gap-1 sm:flex">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex cursor-pointer items-center gap-2 px-3 text-sm font-semibold transition-colors ${
                    active ? 'text-ink' : 'text-ink-faint hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-3 -bottom-px h-[3px] rounded-t-full transition-colors ${
                      active ? 'bg-basil' : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <button
            onClick={handleSignOut}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-tomato-tint hover:text-tomato"
            aria-label="Wyloguj"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Wyloguj</span>
          </button>
        </div>
      </header>

      {/* Main content: jedyny przewijany obszar (zapobiega efektowi rubber band na iOS) */}
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          key={activeTab}
          className="mx-auto w-full max-w-5xl animate-fadeIn px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] pt-6 sm:px-6 sm:pb-16 sm:pt-10"
        >
          {renderContent()}
        </div>
      </main>

      <ToastViewport />

      {/* Mobile tab bar */}
      <nav
        aria-label="Główna nawigacja"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-surface/90 px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-2 backdrop-blur-xl sm:hidden"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex cursor-pointer flex-col items-center gap-1 py-0.5 text-[11px] font-semibold transition-colors ${
                active ? 'text-basil' : 'text-ink-faint'
              }`}
            >
              <span
                className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-basil-tint' : 'bg-transparent'
                }`}
              >
                <Icon className="h-[20px] w-[20px]" aria-hidden="true" />
              </span>
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default AuthenticatedLayout;
