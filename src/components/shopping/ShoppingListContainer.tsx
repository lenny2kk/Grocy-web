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
  getDocs,
  writeBatch,
  serverTimestamp,
  setDoc
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Trash2, User, Users, Loader2, PackageCheck, Check, Plus, X } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { Notice, DatabaseErrorNotice } from '../ui/Notice';
import { showToast, errorMessage } from '../ui/Toast';
import { UNITS, formatQty, normalizeName, roundQty } from '../../lib/units';

interface PantrySnapshotItem {
  name: string;
  quantity: number;
  unit: string;
  minQuantity: number;
}

interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  checked: boolean;
  addedBy?: string;
}

export const ShoppingListContainer: React.FC = () => {
  const { user, userProfile, loading: authLoading, profileError } = useAuth();
  const [activeTab, setActiveTab] = useState<'private' | 'family'>('private');
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [pantryItems, setPantryItems] = useState<PantrySnapshotItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Local operation states
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('szt.');
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const getListPath = () => {
    if (!user || !userProfile) return null;
    return activeTab === 'private'
      ? { ref: collection(db, 'users', user.uid, 'private_shopping_list'), type: 'private' }
      : { ref: collection(db, 'families', userProfile.currentFamilyId, 'family_shopping_list'), type: 'family' };
  };

  useEffect(() => {
    if (authLoading || !userProfile?.currentFamilyId) return;

    const pantryRef = collection(db, 'families', userProfile.currentFamilyId, 'pantry');
    const unsubscribe = onSnapshot(pantryRef, (snapshot) => {
      const list: PantrySnapshotItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          name: d.name || '',
          quantity: Number(d.quantity) || 0,
          unit: d.unit || '',
          minQuantity: Number(d.minQuantity) || 0,
        });
      });
      setPantryItems(list);
    }, (err) => {
      console.error('Error listening to pantry from ShoppingListContainer:', err);
    });

    return () => unsubscribe();
  }, [userProfile?.currentFamilyId, authLoading]);

  useEffect(() => {
    if (authLoading) return;

    const listInfo = getListPath();
    if (!listInfo) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setFirestoreError(null);

    const q = query(listInfo.ref, orderBy('checked', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const shoppingList: ShoppingItem[] = [];
      snapshot.forEach((docSnap) => {
        shoppingList.push({
          id: docSnap.id,
          ...docSnap.data()
        } as ShoppingItem);
      });
      setItems(shoppingList);
      setLoading(false);
    }, (err) => {
      console.error('Error listening to shopping list:', err);
      setFirestoreError(`Błąd pobierania listy zakupów (Firestore): ${err.message}`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [activeTab, userProfile?.currentFamilyId, authLoading]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const listInfo = getListPath();
    if (!listInfo || !user || !userProfile) return;

    const itemName = name.trim();
    const itemQty = parseFloat(quantity);

    if (!itemName) {
      setError('Nazwa produktu jest wymagana.');
      return;
    }

    if (isNaN(itemQty) || itemQty <= 0) {
      setError('Ilość musi być większa od zera.');
      return;
    }

    setIsAdding(true);
    try {
      // Ta sama pozycja (nazwa + jednostka) czeka już na liście? Zwiększ ilość zamiast dublować.
      const duplicate = items.find(
        (i) => !i.checked && normalizeName(i.name) === normalizeName(itemName) && i.unit === unit
      );
      if (duplicate) {
        const newQty = roundQty(duplicate.quantity + itemQty);
        await updateDoc(doc(db, listInfo.ref.path, duplicate.id), { quantity: newQty });
        showToast({ message: `„${duplicate.name}” było już na liście. Teraz: ${formatQty(newQty)} ${duplicate.unit}.` });
        setName('');
        setQuantity('1');
        return;
      }

      const data = {
        name: itemName,
        quantity: itemQty,
        unit: unit,
        checked: false,
        createdAt: serverTimestamp(),
        ...(listInfo.type === 'family' ? { addedBy: userProfile.displayName || 'Członek rodziny' } : {})
      };

      await addDoc(listInfo.ref, data);
      setName('');
      setQuantity('1');
    } catch (err) {
      console.error('Error adding to shopping list:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(`Wystąpił błąd podczas dodawania: ${message}`);
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleCheck = async (itemId: string, currentChecked: boolean) => {
    const listInfo = getListPath();
    if (!listInfo) return;

    try {
      const itemRef = doc(db, listInfo.ref.path, itemId);
      await updateDoc(itemRef, {
        checked: !currentChecked
      });
    } catch (err) {
      console.error('Error toggling check state:', err);
    }
  };

  // Usuwa od razu, a komunikat pozwala cofnąć.
  const handleDeleteItem = async (item: ShoppingItem) => {
    const listInfo = getListPath();
    if (!listInfo) return;

    const { id, ...data } = item;
    const itemRef = doc(db, listInfo.ref.path, id);
    try {
      await deleteDoc(itemRef);
      showToast({
        message: `Usunięto „${item.name}” z listy.`,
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
      showToast({ tone: 'error', message: `Nie udało się usunąć pozycji: ${errorMessage(err)}` });
    }
  };

  const handleCheckoutCheckedItems = async () => {
    const listInfo = getListPath();
    if (!listInfo || !userProfile?.currentFamilyId) return;

    const checkedItems = items.filter(item => item.checked);
    if (checkedItems.length === 0) return;

    setIsCheckingOut(true);
    try {
      const pantryRef = collection(db, 'families', userProfile.currentFamilyId, 'pantry');
      const pantrySnap = await getDocs(pantryRef);
      const pantryItemsMap = new Map<string, { id: string, quantity: number }>();
      
      pantrySnap.forEach(pDoc => {
        const pData = pDoc.data();
        pantryItemsMap.set(pData.name.toLowerCase().trim(), {
          id: pDoc.id,
          quantity: pData.quantity || 0
        });
      });

      const batch = writeBatch(db);

      for (const item of checkedItems) {
        const normName = item.name.toLowerCase().trim();
        
        if (pantryItemsMap.has(normName)) {
          const existing = pantryItemsMap.get(normName)!;
          const targetRef = doc(db, 'families', userProfile.currentFamilyId, 'pantry', existing.id);
          batch.update(targetRef, {
            quantity: roundQty(existing.quantity + item.quantity)
          });
        } else {
          const newPantryDocRef = doc(collection(db, 'families', userProfile.currentFamilyId, 'pantry'));
          batch.set(newPantryDocRef, {
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            minQuantity: 0
          });
        }

        const listDocRef = doc(db, listInfo.ref.path, item.id);
        batch.delete(listDocRef);
      }

      await batch.commit();
      showToast({
        message:
          checkedItems.length === 1
            ? `Przeniesiono „${checkedItems[0].name}” do spiżarni.`
            : `Przeniesiono ${checkedItems.length} produkty do spiżarni.`,
      });
    } catch (err) {
      console.error('Error during checkout:', err);
      showToast({ tone: 'error', message: `Nie udało się przenieść produktów do spiżarni: ${errorMessage(err)}` });
    } finally {
      setIsCheckingOut(false);
    }
  };

  const displayError = profileError || firestoreError;

  const pantryMatch = name.trim()
    ? pantryItems.find((p) => normalizeName(p.name) === normalizeName(name))
    : undefined;

  // Wybranie produktu ze spiżarni podpowiada też jego jednostkę.
  const handleNameChange = (value: string) => {
    setName(value);
    const match = pantryItems.find((p) => normalizeName(p.name) === normalizeName(value));
    if (match?.unit) setUnit(match.unit);
  };

  const toBuy = items.filter((item) => !item.checked);
  const inCart = items.filter((item) => item.checked);

  const renderRow = (item: ShoppingItem) => (
    <li key={item.id} className="flex items-center gap-1 py-1 pl-1 pr-2 sm:pr-3">
      <button
        onClick={() => handleToggleCheck(item.id, item.checked)}
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.checked ? `Odznacz: ${item.name}` : `Zaznacz jako kupione: ${item.name}`}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
      >
        <span
          className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 transition-colors ${
            item.checked ? 'border-basil bg-basil text-white' : 'border-line-strong bg-surface hover:border-basil'
          }`}
        >
          {item.checked && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
        </span>
      </button>

      <div className="min-w-0 flex-1 py-2">
        <span
          className={`block truncate text-[15px] ${
            item.checked ? 'text-ink-faint line-through decoration-ink-faint/60' : 'font-semibold text-ink'
          }`}
        >
          {item.name}
        </span>
        {activeTab === 'family' && item.addedBy && (
          <span className="mt-0.5 block text-[13px] text-ink-faint">Dodał(a): {item.addedBy}</span>
        )}
      </div>

      <span className={`shrink-0 text-sm tabular-nums ${item.checked ? 'text-ink-faint' : 'font-semibold text-ink-soft'}`}>
        {formatQty(item.quantity)} {item.unit}
      </span>
      <button
        onClick={() => handleDeleteItem(item)}
        className="icon-btn-danger ml-1"
        title="Usuń"
        aria-label={`Usuń z listy: ${item.name}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Lista zakupów"
        lede={
          activeTab === 'family'
            ? 'Wspólna lista całej rodziny. Zmiany widać od razu u wszystkich.'
            : 'Twoja prywatna lista. Nikt poza Tobą jej nie widzi.'
        }
      >
        {/* Selector tabs */}
        <div className="flex w-full rounded-xl bg-line-track p-1 sm:w-auto" role="group" aria-label="Wybierz listę">
          <button
            onClick={() => setActiveTab('private')}
            aria-pressed={activeTab === 'private'}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors sm:flex-none ${
              activeTab === 'private' ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <User className="h-4 w-4" aria-hidden="true" />
            Prywatna
          </button>
          <button
            onClick={() => setActiveTab('family')}
            aria-pressed={activeTab === 'family'}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors sm:flex-none ${
              activeTab === 'family' ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Rodzinna
          </button>
        </div>
      </PageHeader>

      {displayError && <DatabaseErrorNotice message={displayError} />}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_1fr] lg:gap-8">
        {/* Form to add */}
        <aside className="lg:sticky lg:top-0">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            aria-expanded={showForm}
            aria-controls="shopping-add-form"
            className="btn-secondary w-full lg:hidden"
          >
            {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {showForm ? 'Zamknij' : 'Dodaj do listy'}
          </button>

          <div id="shopping-add-form" className={`panel mt-3 space-y-4 p-5 lg:mt-0 ${showForm ? 'block' : 'hidden lg:block'}`}>
            <h2 className="section-title">Dodaj do listy</h2>

            {error && <Notice tone="error" compact>{error}</Notice>}

            <form onSubmit={handleAddItem} className="space-y-3">
              <div>
                <label htmlFor="shopping-name" className="field-label">
                  Nazwa
                </label>
                <input
                  id="shopping-name"
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="np. Chleb, Masło"
                  className="field"
                  list="shopping-pantry-names"
                  autoComplete="off"
                  aria-describedby={pantryMatch ? 'shopping-pantry-hint' : undefined}
                  required
                />
                <datalist id="shopping-pantry-names">
                  {pantryItems.map((p) => (
                    <option key={p.name} value={p.name} />
                  ))}
                </datalist>
                {pantryMatch && (
                  <p id="shopping-pantry-hint" className="mt-1.5 text-[13px] text-ink-soft">
                    W spiżarni:{' '}
                    <strong className={pantryMatch.quantity <= 0 ? 'text-tomato' : pantryMatch.quantity <= pantryMatch.minQuantity ? 'text-mustard' : 'text-ink'}>
                      {formatQty(pantryMatch.quantity)} {pantryMatch.unit}
                    </strong>
                    {pantryMatch.quantity > pantryMatch.minQuantity && pantryMatch.quantity > 0 && ', zapas w porządku'}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="shopping-qty" className="field-label">
                    Ilość
                  </label>
                  <input
                    id="shopping-qty"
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
                  <label htmlFor="shopping-unit" className="field-label">
                    Jednostka
                  </label>
                  <select id="shopping-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="field">
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button type="submit" disabled={isAdding} className="btn-primary w-full">
                {isAdding ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Dodawanie" /> : 'Dodaj pozycję'}
              </button>
            </form>
          </div>
        </aside>

        {/* Items list */}
        <section aria-label="Pozycje na liście" className="min-w-0 space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-ink-soft">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-basil" aria-hidden="true" />
              Ładowanie listy...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
              <p className="font-display text-lg font-bold">Lista jest pusta</p>
              <p className="mt-1 text-sm text-ink-soft">
                Dopisz coś ręcznie albo dodaj składniki z przepisu w zakładce Przepisy.
              </p>
            </div>
          ) : (
            <>
              {toBuy.length > 0 ? (
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-ink-soft">
                    Do kupienia <span className="tabular-nums text-ink-faint">{toBuy.length}</span>
                  </h2>
                  <ul className="panel divide-y divide-line">{toBuy.map(renderRow)}</ul>
                </div>
              ) : (
                <p className="rounded-2xl bg-basil-tint px-5 py-4 text-sm font-semibold text-basil-dark">
                  Wszystko z listy jest już w koszyku.
                </p>
              )}

              {inCart.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-ink-soft">
                      W koszyku <span className="tabular-nums text-ink-faint">{inCart.length}</span>
                    </h2>
                  </div>
                  <ul className="divide-y divide-line rounded-2xl border border-line bg-surface/60">{inCart.map(renderRow)}</ul>

                  <button
                    onClick={handleCheckoutCheckedItems}
                    disabled={isCheckingOut}
                    className="btn-primary mt-3 w-full"
                  >
                    {isCheckingOut ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Przenoszenie...
                      </>
                    ) : (
                      <>
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                        Kupione: przenieś do spiżarni ({inCart.length})
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
