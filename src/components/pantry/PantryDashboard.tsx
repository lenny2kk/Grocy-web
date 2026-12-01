/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  query, 
  orderBy,
  setDoc
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Plus, Minus, Trash2, Search, Loader2, X, Pencil } from 'lucide-react';
import { showToast, errorMessage } from '../ui/Toast';
import { UNITS, stepFor, roundQty, formatQty, normalizeName } from '../../lib/units';
import { EditPantryItemDialog } from './EditPantryItemDialog';
import { PageHeader } from '../ui/PageHeader';
import { Notice, DatabaseErrorNotice } from '../ui/Notice';
import { StockGauge, getStockTone } from '../ui/StockGauge';

type Filter = 'all' | 'restock' | 'out';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'restock', label: 'Do uzupełnienia' },
  { id: 'out', label: 'Brak' },
];

const pluralProducts = (n: number) => {
  if (n === 1) return 'produkt';
  const lastTwo = n % 100;
  const last = n % 10;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'produkty';
  return 'produktów';
};

interface PantryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  minQuantity: number;
}

export const PantryDashboard: React.FC = () => {
  const { userProfile, loading: authLoading, profileError } = useAuth();
  const [items, setItems] = useState<PantryItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  
  // Local operation states
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('szt.');
  const [minQuantity, setMinQuantity] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PantryItem | null>(null);

  useEffect(() => {
    // If auth is still loading, wait
    if (authLoading) return;

    // If auth completed but profile doesn't exist/can't be fetched
    if (!userProfile?.currentFamilyId || userProfile.currentFamilyId.trim() === '') {
      console.error('PantryDashboard: Missing or empty currentFamilyId', userProfile);
      setFirestoreError('Błąd: Brak przypisanego identyfikatora rodziny (currentFamilyId) w profilu użytkownika. Skonfiguruj grupę w Ustawieniach.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setFirestoreError(null);

    // Timeout fallback (5 seconds) to prevent infinite spinner if Firebase hangs
    const timeoutId = setTimeout(() => {
      setLoading((currLoading) => {
        if (currLoading) {
          console.warn('PantryDashboard subscription loading timeout exceeded.');
          setFirestoreError('Przekroczono limit czasu oczekiwania na połączenie. Spróbuj odświeżyć stronę.');
          return false;
        }
        return currLoading;
      });
    }, 5000);

    let unsubscribe = () => {};

    try {
      const pantryRef = collection(db, 'families', userProfile.currentFamilyId, 'pantry');
      // Zapytanie posortowane alfabetycznie
      const q = query(pantryRef, orderBy('name', 'asc'));

      unsubscribe = onSnapshot(q, (snapshot) => {
        clearTimeout(timeoutId);
        const pantryList: PantryItem[] = [];
        snapshot.forEach((docSnap) => {
          pantryList.push({
            id: docSnap.id,
            ...docSnap.data()
          } as PantryItem);
        });
        setItems(pantryList);
        setLoading(false);
      }, (err) => {
        clearTimeout(timeoutId);
        console.error('Firestore onSnapshot error in PantryDashboard:', err);
        setFirestoreError(`Błąd pobierania danych ze spiżarni (Firestore): ${err.message}`);
        setLoading(false);
      });
    } catch (err) {
      clearTimeout(timeoutId);
      console.error('Synchronous error setting up pantry subscription:', err);
      const message = err instanceof Error ? err.message : String(err);
      setFirestoreError(`Błąd inicjalizacji połączenia z Firestore: ${message}`);
      setLoading(false);
    }

    return () => {
      clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [userProfile?.currentFamilyId, authLoading]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsAdding(true);

    try {
      const familyId = userProfile?.currentFamilyId;
      
      // 2. Walidacja currentFamilyId przed wykonaniem addDoc/setDoc
      if (!familyId || familyId.trim() === '') {
        throw new Error('Brak przypisanego identyfikatora rodziny (currentFamilyId). Zarejestruj się ponownie lub dołącz do rodziny w zakładce Ustawienia.');
      }

      const itemName = name.trim();
      const itemQty = parseFloat(quantity);
      const itemMinQty = parseFloat(minQuantity);

      if (!itemName) {
        throw new Error('Nazwa produktu jest wymagana.');
      }

      if (isNaN(itemQty) || itemQty < 0) {
        throw new Error('Ilość musi być liczbą nieujemną.');
      }

      // Ten sam produkt w tej samej jednostce już jest? Zwiększ jego stan zamiast tworzyć duplikat.
      const existing = items.find((i) => normalizeName(i.name) === normalizeName(itemName) && i.unit === unit);
      if (existing) {
        const newQty = roundQty(existing.quantity + itemQty);
        await updateDoc(doc(db, 'families', familyId, 'pantry', existing.id), { quantity: newQty });
        showToast({ message: `„${existing.name}” był już w spiżarni. Nowy stan: ${formatQty(newQty)} ${existing.unit}.` });
        setName('');
        setQuantity('1');
        setMinQuantity('0');
        return;
      }

      // Dane trafiają pod poprawną ścieżkę /families/${currentFamilyId}/pantry
      const pantryRef = collection(db, 'families', familyId, 'pantry');
      await addDoc(pantryRef, {
        name: itemName,
        quantity: itemQty,
        unit: unit,
        minQuantity: isNaN(itemMinQty) ? 0 : itemMinQty,
      });

      setName('');
      setQuantity('1');
      setMinQuantity('0');
    } catch (err) {
      console.error('Error adding product in handleCreateProduct:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(`Wystąpił błąd podczas dodawania do spiżarni: ${message}`);
    } finally {
      // 1. Zresetuj stan ładowania w bloku finally
      setIsAdding(false);
    }
  };

  const handleUpdateQty = async (item: PantryItem, direction: 1 | -1) => {
    if (!userProfile?.currentFamilyId) return;

    const newQty = Math.max(0, roundQty(item.quantity + direction * stepFor(item.unit)));
    try {
      const itemRef = doc(db, 'families', userProfile.currentFamilyId, 'pantry', item.id);
      await updateDoc(itemRef, {
        quantity: newQty
      });
    } catch (err) {
      console.error('Error updating quantity:', err);
      showToast({ tone: 'error', message: `Nie udało się zmienić ilości: ${errorMessage(err)}` });
    }
  };

  const handleSaveEdit = async (id: string, data: Omit<PantryItem, 'id'>) => {
    if (!userProfile?.currentFamilyId) return;
    await updateDoc(doc(db, 'families', userProfile.currentFamilyId, 'pantry', id), { ...data });
    showToast({ message: `Zapisano zmiany: ${data.name}.` });
  };

  // Usuwa od razu, a komunikat pozwala cofnąć (zamiast okienka „Czy na pewno?”).
  const handleDeleteItem = async (item: PantryItem) => {
    const familyId = userProfile?.currentFamilyId;
    if (!familyId) return;

    const { id, ...data } = item;
    const itemRef = doc(db, 'families', familyId, 'pantry', id);
    try {
      await deleteDoc(itemRef);
      showToast({
        message: `Usunięto „${item.name}”.`,
        action: {
          label: 'Cofnij',
          onClick: () => {
            setDoc(itemRef, data).catch((err) =>
              showToast({ tone: 'error', message: `Nie udało się przywrócić: ${errorMessage(err)}` })
            );
          },
        },
      });
    } catch (err) {
      console.error('Error deleting item:', err);
      showToast({ tone: 'error', message: `Nie udało się usunąć produktu: ${errorMessage(err)}` });
    }
  };

  const counts: Record<Filter, number> = {
    all: items.length,
    restock: items.filter((i) => getStockTone(i.quantity, i.minQuantity) !== 'ok').length,
    out: items.filter((i) => getStockTone(i.quantity, i.minQuantity) === 'out').length,
  };
  const needsRestockCount = counts.restock;

  const filteredItems = items.filter((item) => {
    if (!item.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    const tone = getStockTone(item.quantity, item.minQuantity);
    if (filter === 'restock') return tone !== 'ok';
    if (filter === 'out') return tone === 'out';
    return true;
  });

  const displayError = profileError || firestoreError;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Spiżarnia"
        lede={
          items.length === 0
            ? 'Co masz w domu i czego zaczyna brakować.'
            : needsRestockCount === 0
              ? `${items.length} ${pluralProducts(items.length)}, wszystkiego wystarczy.`
              : `${items.length} ${pluralProducts(items.length)}, ${needsRestockCount} do uzupełnienia.`
        }
      >
        <div className="relative w-full sm:w-72">
          <label htmlFor="pantry-search" className="sr-only">
            Szukaj produktu
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <input
            id="pantry-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj produktu..."
            className="field pl-9"
          />
        </div>
      </PageHeader>

      {displayError && <DatabaseErrorNotice message={displayError} />}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_1fr] lg:gap-8">
        {/* Add product */}
        <aside className="lg:sticky lg:top-0">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            aria-expanded={showForm}
            aria-controls="pantry-add-form"
            className="btn-secondary w-full lg:hidden"
          >
            {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {showForm ? 'Zamknij' : 'Dodaj produkt'}
          </button>

          <div id="pantry-add-form" className={`panel mt-3 space-y-4 p-5 lg:mt-0 ${showForm ? 'block' : 'hidden lg:block'}`}>
            <h2 className="section-title">Dodaj produkt</h2>

            {error && <Notice tone="error" compact>{error}</Notice>}

            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div>
                <label htmlFor="pantry-name" className="field-label">
                  Nazwa
                </label>
                <input
                  id="pantry-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="np. Mleko, Ryż"
                  className="field"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pantry-qty" className="field-label">
                    Ilość
                  </label>
                  <input
                    id="pantry-qty"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="1"
                    className="field"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="pantry-unit" className="field-label">
                    Jednostka
                  </label>
                  <select id="pantry-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="field">
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pantry-min" className="field-label">
                  Ostrzegaj poniżej
                </label>
                <input
                  id="pantry-min"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                  placeholder="0"
                  className="field"
                  aria-describedby="pantry-min-hint"
                />
                <p id="pantry-min-hint" className="mt-1.5 text-[13px] leading-snug text-ink-faint">
                  Gdy stan spadnie do tej ilości, produkt trafi do „Do uzupełnienia”. Zostaw 0, żeby nie ostrzegać.
                </p>
              </div>

              <button type="submit" disabled={isAdding} className="btn-primary w-full">
                {isAdding ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Dodawanie" /> : 'Dodaj do spiżarni'}
              </button>
            </form>
          </div>
        </aside>

        {/* Product list */}
        <section aria-label="Produkty w spiżarni" className="min-w-0 space-y-4">
          {items.length > 0 && (
            <div className="flex flex-wrap gap-1.5 sm:gap-2" role="group" aria-label="Filtruj produkty">
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    aria-pressed={active}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold sm:gap-2 sm:px-3.5 sm:text-sm transition-colors ${
                      active
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {f.label}
                    <span className={`tabular-nums ${active ? 'text-white/70' : 'text-ink-faint'}`}>{counts[f.id]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-ink-soft">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-basil" aria-hidden="true" />
              Ładowanie spiżarni...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
              {items.length === 0 ? (
                <>
                  <p className="font-display text-lg font-bold">Spiżarnia jest pusta</p>
                  <p className="mt-1 text-sm text-ink-soft">Dodaj pierwszy produkt, a tutaj zobaczysz, ile go zostało.</p>
                </>
              ) : (
                <>
                  <p className="font-display text-lg font-bold">Nic tu nie pasuje</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {search ? `Brak produktów pasujących do „${search}”.` : 'Żaden produkt nie ma takiego stanu.'}
                  </p>
                </>
              )}
            </div>
          ) : (
            <ul className="panel divide-y divide-line overflow-hidden">
              {filteredItems.map((item) => {
                const tone = getStockTone(item.quantity, item.minQuantity);
                return (
                  <li key={item.id} className="group flex items-center gap-3 px-4 py-4 sm:gap-5 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex items-baseline justify-between gap-3">
                        <h3 className="min-w-0 text-base font-semibold leading-snug">
                          <button
                            type="button"
                            onClick={() => setEditing(item)}
                            className="group/name inline-flex cursor-pointer items-center gap-1.5 break-words text-left hover:text-basil"
                            aria-label={`Edytuj: ${item.name}`}
                          >
                            {item.name}
                            <Pencil className="h-3.5 w-3.5 shrink-0 text-ink-faint opacity-0 transition-opacity group-hover/name:opacity-100 group-focus-visible/name:opacity-100" aria-hidden="true" />
                          </button>
                        </h3>
                        {tone !== 'ok' && (
                          <span className={`shrink-0 text-[13px] font-semibold ${tone === 'out' ? 'text-tomato' : 'text-mustard'}`}>
                            {tone === 'out' ? 'Brak' : 'Kończy się'}
                          </span>
                        )}
                      </div>
                      <StockGauge quantity={item.quantity} minQuantity={item.minQuantity} />
                      <p className="mt-2 text-[13px] text-ink-soft">
                        Stan: <strong className="font-semibold tabular-nums text-ink">{formatQty(item.quantity)}</strong> {item.unit}
                        {item.minQuantity > 0 && (
                          <span className="text-ink-faint">, min. {formatQty(item.minQuantity)}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center rounded-xl border border-line bg-paper p-0.5">
                      <button
                        onClick={() => handleUpdateQty(item, -1)}
                        className="icon-btn hover:bg-surface"
                        disabled={item.quantity <= 0}
                        title="Zmniejsz"
                        aria-label={`Zmniejsz o ${formatQty(stepFor(item.unit))} ${item.unit}: ${item.name}`}
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => handleUpdateQty(item, 1)}
                        className="icon-btn hover:bg-surface"
                        title="Zwiększ"
                        aria-label={`Zwiększ o ${formatQty(stepFor(item.unit))} ${item.unit}: ${item.name}`}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      onClick={() => handleDeleteItem(item)}
                      className="icon-btn-danger md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                      title="Usuń"
                      aria-label={`Usuń: ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <EditPantryItemDialog item={editing} onClose={() => setEditing(null)} onSave={handleSaveEdit} />
    </div>
  );
};
