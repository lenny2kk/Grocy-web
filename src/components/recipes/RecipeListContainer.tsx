/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { 
  collection, 
  addDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  query, 
  orderBy,
  writeBatch,
  serverTimestamp,
  setDoc,
  getDocs
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Trash2, Loader2, ShoppingCart, Plus, X, Check } from 'lucide-react';
import { showToast, errorMessage } from '../ui/Toast';
import { Dialog } from '../ui/Dialog';
import { UNITS, formatQty, normalizeName, roundQty } from '../../lib/units';

const pluralIngredients = (n: number) => {
  if (n === 1) return 'składnik';
  const lastTwo = n % 100;
  const last = n % 10;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'składniki';
  return 'składników';
};
import { PageHeader } from '../ui/PageHeader';
import { Notice, DatabaseErrorNotice } from '../ui/Notice';

interface Ingredient {
  name: string;
  quantity: number;
  unit: string;
}

interface Recipe {
  id: string;
  name: string;
  description: string;
  ingredients: Ingredient[];
}

export const RecipeListContainer: React.FC = () => {
  const { user, userProfile, loading: authLoading, profileError } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [pantryItems, setPantryItems] = useState<{ name: string; quantity: number; unit: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // Local operation states
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [currentIngName, setCurrentIngName] = useState('');
  const [currentIngQty, setCurrentIngQty] = useState('1');
  const [currentIngUnit, setCurrentIngUnit] = useState('szt.');

  // Modal / Selection for Magic Cart
  const [activeRecipeForCart, setActiveRecipeForCart] = useState<Recipe | null>(null);
  const [isCopying, setIsCopying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cartSelection, setCartSelection] = useState<Set<number>>(new Set());
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (authLoading || !userProfile?.currentFamilyId) return;

    const pantryRef = collection(db, 'families', userProfile.currentFamilyId, 'pantry');
    const unsubscribe = onSnapshot(pantryRef, (snapshot) => {
      const list: { name: string; quantity: number; unit: string }[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({ name: data.name || '', quantity: Number(data.quantity) || 0, unit: data.unit || '' });
      });
      setPantryItems(list);
    }, (err) => {
      console.error('Error listening to pantry from RecipeListContainer:', err);
    });

    return () => unsubscribe();
  }, [userProfile?.currentFamilyId, authLoading]);

  useEffect(() => {
    if (authLoading) return;

    if (!userProfile?.currentFamilyId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setFirestoreError(null);

    const recipesRef = collection(db, 'families', userProfile.currentFamilyId, 'recipes');
    const q = query(recipesRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recipesList: Recipe[] = [];
      snapshot.forEach((docSnap) => {
        recipesList.push({
          id: docSnap.id,
          ...docSnap.data()
        } as Recipe);
      });
      setRecipes(recipesList);
      setLoading(false);
    }, (err) => {
      console.error('Error listening to recipes:', err);
      setFirestoreError(`Błąd pobierania przepisów (Firestore): ${err.message}`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userProfile?.currentFamilyId, authLoading]);

  const handleAddIngredientRow = () => {
    const ingName = currentIngName.trim();
    const ingQty = parseFloat(currentIngQty);

    if (!ingName) return;
    if (isNaN(ingQty) || ingQty <= 0) return;

    setIngredients([
      ...ingredients,
      { name: ingName, quantity: ingQty, unit: currentIngUnit }
    ]);

    setCurrentIngName('');
    setCurrentIngQty('1');
  };

  const handleRemoveIngredientRow = (index: number) => {
    setIngredients(ingredients.filter((_, i) => i !== index));
  };

  const handleAddRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!userProfile?.currentFamilyId) return;

    const recipeName = name.trim();
    if (!recipeName) {
      setError('Nazwa przepisu jest wymagana.');
      return;
    }

    if (ingredients.length === 0) {
      setError('Dodaj przynajmniej jeden składnik.');
      return;
    }

    try {
      const recipesRef = collection(db, 'families', userProfile.currentFamilyId, 'recipes');
      await addDoc(recipesRef, {
        name: recipeName,
        description: description.trim(),
        ingredients: ingredients,
        createdAt: serverTimestamp()
      });

      setName('');
      setDescription('');
      setIngredients([]);
      showToast({ message: `Zapisano przepis: ${recipeName}.` });
      setShowForm(false);
    } catch (err) {
      console.error('Error adding recipe:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(`Wystąpił błąd podczas zapisywania przepisu: ${message}`);
    }
  };

  // Ile danego składnika jest w spiżarni (0 = brak). Liczymy tylko produkty z dodatnim stanem.
  const pantryQtyFor = (ingName: string) => {
    const p = pantryItems.find((x) => normalizeName(x.name) === normalizeName(ingName));
    return p && p.quantity > 0 ? p : null;
  };
  const hasInPantry = (ingName: string) => !!pantryQtyFor(ingName);

  // Usuwa od razu, a komunikat pozwala cofnąć.
  const handleDeleteRecipe = async (recipe: Recipe) => {
    const familyId = userProfile?.currentFamilyId;
    if (!familyId) return;

    const { id, ...data } = recipe;
    const recipeRef = doc(db, 'families', familyId, 'recipes', id);
    try {
      await deleteDoc(recipeRef);
      showToast({
        message: `Usunięto przepis „${recipe.name}”.`,
        action: {
          label: 'Cofnij',
          onClick: () => {
            setDoc(recipeRef, data).catch((err) =>
              showToast({ tone: 'error', message: `Nie udało się przywrócić: ${errorMessage(err)}` })
            );
          },
        },
      });
    } catch (err) {
      console.error('Error deleting recipe:', err);
      showToast({ tone: 'error', message: `Nie udało się usunąć przepisu: ${errorMessage(err)}` });
    }
  };

  // Otwiera okno z listą składników; te, których brakuje w spiżarni, są od razu zaznaczone.
  const openCartDialog = (recipe: Recipe) => {
    const missing = new Set<number>();
    (recipe.ingredients ?? []).forEach((ing, idx) => {
      if (!pantryQtyFor(ing.name)) missing.add(idx);
    });
    setCartSelection(missing);
    setActiveRecipeForCart(recipe);
  };

  const toggleCartItem = (idx: number) => {
    setCartSelection((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleMagicCopyIngredients = async (targetList: 'private' | 'family') => {
    if (!user || !userProfile || !activeRecipeForCart) return;

    const chosen = (activeRecipeForCart.ingredients ?? []).filter((_, idx) => cartSelection.has(idx));
    if (chosen.length === 0) return;

    setIsCopying(true);
    try {
      const targetColRef = targetList === 'private'
        ? collection(db, 'users', user.uid, 'private_shopping_list')
        : collection(db, 'families', userProfile.currentFamilyId, 'family_shopping_list');

      // Pozycje, które już czekają na liście – zwiększymy ich ilość zamiast dublować.
      const existing = new Map<string, { id: string; quantity: number }>();
      try {
        const snap = await getDocs(targetColRef);
        snap.forEach((d) => {
          const x = d.data();
          if (!x.checked) existing.set(`${normalizeName(x.name || '')}|${x.unit}`, { id: d.id, quantity: Number(x.quantity) || 0 });
        });
      } catch (err) {
        console.warn('Nie udało się odczytać listy do scalenia duplikatów:', err);
      }

      const batch = writeBatch(db);
      for (const ing of chosen) {
        const match = existing.get(`${normalizeName(ing.name)}|${ing.unit}`);
        if (match) {
          batch.update(doc(db, targetColRef.path, match.id), { quantity: roundQty(match.quantity + ing.quantity) });
          continue;
        }
        batch.set(doc(targetColRef), {
          name: ing.name.trim(),
          quantity: ing.quantity,
          unit: ing.unit,
          checked: false,
          createdAt: serverTimestamp(),
          ...(targetList === 'family' ? { addedBy: userProfile.displayName || 'Członek rodziny' } : {})
        });
      }

      await batch.commit();
      showToast({
        message: `Dodano ${chosen.length} ${pluralIngredients(chosen.length)} do listy ${
          targetList === 'private' ? 'prywatnej' : 'rodzinnej'
        }.`,
      });
      setActiveRecipeForCart(null);
    } catch (err) {
      console.error('Error copying ingredients:', err);
      showToast({ tone: 'error', message: `Nie udało się dodać składników: ${errorMessage(err)}` });
    } finally {
      setIsCopying(false);
    }
  };

  const displayError = profileError || firestoreError;

  // Wybranie składnika ze spiżarni podpowiada też jego jednostkę.
  const handleIngNameChange = (value: string) => {
    setCurrentIngName(value);
    const match = pantryItems.find((p) => normalizeName(p.name) === normalizeName(value));
    if (match?.unit) setCurrentIngUnit(match.unit);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Przepisy"
        lede="Zapisz ulubione dania, a brakujące składniki dodasz do zakupów jednym kliknięciem."
      />

      {displayError && <DatabaseErrorNotice message={displayError} />}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_1fr] lg:gap-8">
        {/* Form to add recipe */}
        <aside className="lg:sticky lg:top-0">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            aria-expanded={showForm}
            aria-controls="recipe-add-form"
            className="btn-secondary w-full lg:hidden"
          >
            {showForm ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {showForm ? 'Zamknij' : 'Nowy przepis'}
          </button>

          <div id="recipe-add-form" className={`panel mt-3 space-y-4 p-5 lg:mt-0 ${showForm ? 'block' : 'hidden lg:block'}`}>
            <h2 className="section-title">Nowy przepis</h2>

            {error && <Notice tone="error" compact>{error}</Notice>}

            <form onSubmit={handleAddRecipe} className="space-y-4">
              <div>
                <label htmlFor="recipe-name" className="field-label">
                  Nazwa
                </label>
                <input
                  id="recipe-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="np. Spaghetti Bolognese"
                  className="field"
                  required
                />
              </div>

              <div>
                <label htmlFor="recipe-desc" className="field-label">
                  Jak przygotować <span className="font-normal text-ink-faint">(opcjonalnie)</span>
                </label>
                <textarea
                  id="recipe-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="np. Ugotuj makaron, dodaj sos..."
                  rows={3}
                  className="field resize-y"
                />
              </div>

              {/* Ingredients sub-form */}
              <fieldset className="space-y-2 border-t border-line pt-4">
                <legend className="field-label float-left w-full">Składniki</legend>

                {ingredients.length > 0 && (
                  <ul className="clear-both space-y-1.5 pb-1">
                    {ingredients.map((ing, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-paper py-1.5 pl-3 pr-1 text-sm"
                      >
                        <span className="truncate font-semibold">{ing.name}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="tabular-nums text-ink-soft">
                            {formatQty(ing.quantity)} {ing.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveIngredientRow(idx)}
                            className="icon-btn-danger h-7 w-7"
                            aria-label={`Usuń składnik: ${ing.name}`}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="clear-both space-y-2">
                  <label htmlFor="ing-name" className="sr-only">
                    Nazwa składnika
                  </label>
                  <input
                    id="ing-name"
                    type="text"
                    value={currentIngName}
                    onChange={(e) => handleIngNameChange(e.target.value)}
                    list="recipe-pantry-names"
                    autoComplete="off"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddIngredientRow();
                      }
                    }}
                    placeholder="Nazwa składnika (np. Makaron)"
                    className="field"
                  />
                  <datalist id="recipe-pantry-names">
                    {pantryItems.map((p) => (
                      <option key={p.name} value={p.name} />
                    ))}
                  </datalist>
                  <div className="grid grid-cols-2 gap-2">
                    <label htmlFor="ing-qty" className="sr-only">
                      Ilość składnika
                    </label>
                    <input
                      id="ing-qty"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={currentIngQty}
                      onChange={(e) => setCurrentIngQty(e.target.value)}
                      placeholder="Ilość"
                      className="field"
                    />
                    <label htmlFor="ing-unit" className="sr-only">
                      Jednostka składnika
                    </label>
                    <select
                      id="ing-unit"
                      value={currentIngUnit}
                      onChange={(e) => setCurrentIngUnit(e.target.value)}
                      className="field"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="button" onClick={handleAddIngredientRow} className="btn-secondary w-full py-2">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Dodaj składnik
                  </button>
                </div>
              </fieldset>

              <button type="submit" className="btn-primary w-full">
                Zapisz przepis
              </button>
            </form>
          </div>
        </aside>

        {/* Recipe list */}
        <section aria-label="Zapisane przepisy" className="min-w-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-ink-soft">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-basil" aria-hidden="true" />
              Ładowanie przepisów...
            </div>
          ) : recipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
              <p className="font-display text-lg font-bold">Brak przepisów w bazie.</p>
              <p className="mt-1 text-sm text-ink-soft">Zapisz pierwsze danie razem ze składnikami.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {recipes.map((recipe) => {
                const ings = recipe.ingredients ?? [];
                const missing = ings.filter((ing) => !hasInPantry(ing.name)).length;
                return (
                  <article key={recipe.id} className="panel flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-xl font-bold leading-tight tracking-[-0.01em]">{recipe.name}</h3>
                      <button
                        onClick={() => handleDeleteRecipe(recipe)}
                        className="icon-btn-danger -mr-2 -mt-1"
                        title="Usuń przepis"
                        aria-label={`Usuń przepis: ${recipe.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {recipe.description && (
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-soft">{recipe.description}</p>
                    )}

                    <ul className="mt-4 flex-1 divide-y divide-line border-y border-line text-sm">
                      {ings.map((ing, idx) => {
                        const owned = hasInPantry(ing.name);
                        return (
                          <li key={idx} className="flex items-center justify-between gap-3 py-2">
                            <span className={`flex min-w-0 items-center gap-2 ${owned ? 'text-ink-faint' : 'font-semibold text-ink'}`}>
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                                  owned ? 'bg-basil-tint text-basil' : 'border border-line-strong'
                                }`}
                                aria-hidden="true"
                              >
                                {owned && <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                              <span className="truncate">{ing.name}</span>
                              {owned && <span className="sr-only">(masz w spiżarni)</span>}
                            </span>
                            <span className="shrink-0 tabular-nums text-ink-soft">
                              {formatQty(ing.quantity)} {ing.unit}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    <p className="mt-3 text-[13px] text-ink-faint">
                      {ings.length === 0
                        ? 'Brak składników.'
                        : missing === 0
                          ? 'Masz w spiżarni wszystkie składniki.'
                          : `Brakuje ${missing} z ${ings.length} składników.`}
                    </p>

                    <button onClick={() => openCartDialog(recipe)} className="btn-secondary mt-3 w-full">
                      <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                      Dodaj do listy zakupów
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Choose ingredients and shopping list */}
      <Dialog
        open={!!activeRecipeForCart}
        onClose={() => setActiveRecipeForCart(null)}
        busy={isCopying}
        title="Dodaj składniki do zakupów"
        description="Zaznaczyliśmy to, czego brakuje w spiżarni. Możesz to zmienić."
      >
        {activeRecipeForCart && (
          <div className="space-y-5">
            <ul className="divide-y divide-line rounded-xl border border-line">
              {(activeRecipeForCart.ingredients ?? []).map((ing, idx) => {
                const owned = pantryQtyFor(ing.name);
                const inputId = `cart-ing-${idx}`;
                return (
                  <li key={idx}>
                    <label htmlFor={inputId} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={cartSelection.has(idx)}
                        onChange={() => toggleCartItem(idx)}
                        className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[#2E6B4E]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{ing.name}</span>
                        {owned && (
                          <span className="block text-[13px] text-ink-faint">
                            W spiżarni: {formatQty(owned.quantity)} {owned.unit}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums text-ink-soft">
                        {formatQty(ing.quantity)} {ing.unit}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            <div>
              <p className="mb-2 text-sm text-ink-soft">
                Gdzie dodać składniki z przepisu: <strong className="text-ink">{activeRecipeForCart.name}</strong>?
              </p>
              <div className="grid gap-2">
                <button
                  onClick={() => handleMagicCopyIngredients('family')}
                  disabled={isCopying || cartSelection.size === 0}
                  className="btn-primary w-full py-3"
                  autoFocus
                >
                  {isCopying ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Dodawanie" /> : 'Lista rodzinna'}
                </button>
                <button
                  onClick={() => handleMagicCopyIngredients('private')}
                  disabled={isCopying || cartSelection.size === 0}
                  className="btn-secondary w-full py-3"
                >
                  Lista prywatna
                </button>
              </div>
              {cartSelection.size === 0 && (
                <p className="mt-2 text-center text-[13px] text-ink-faint">Zaznacz przynajmniej jeden składnik.</p>
              )}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};
