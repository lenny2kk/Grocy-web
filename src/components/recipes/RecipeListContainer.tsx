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
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Trash2, Loader2, ShoppingCart, Plus, X, Check } from 'lucide-react';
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
  const [pantryItems, setPantryItems] = useState<{ name: string; quantity: number }[]>([]);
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
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (authLoading || !userProfile?.currentFamilyId) return;

    const pantryRef = collection(db, 'families', userProfile.currentFamilyId, 'pantry');
    const unsubscribe = onSnapshot(pantryRef, (snapshot) => {
      const list: { name: string; quantity: number }[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({ name: data.name || '', quantity: Number(data.quantity) || 0 });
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
    setSuccessMsg(null);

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
      setSuccessMsg('Pomyślnie dodano przepis!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Error adding recipe:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(`Wystąpił błąd podczas zapisywania przepisu: ${message}`);
    }
  };

  const handleDeleteRecipe = async (recipeId: string) => {
    if (!userProfile?.currentFamilyId) return;
    if (!window.confirm('Czy na pewno chcesz usunąć ten przepis?')) return;

    try {
      const recipeRef = doc(db, 'families', userProfile.currentFamilyId, 'recipes', recipeId);
      await deleteDoc(recipeRef);
    } catch (err) {
      console.error('Error deleting recipe:', err);
    }
  };

  const handleMagicCopyIngredients = async (targetList: 'private' | 'family') => {
    if (!user || !userProfile || !activeRecipeForCart) return;

    setIsCopying(true);
    try {
      const batch = writeBatch(db);
      
      const targetColRef = targetList === 'private'
        ? collection(db, 'users', user.uid, 'private_shopping_list')
        : collection(db, 'families', userProfile.currentFamilyId, 'family_shopping_list');

      let copiedCount = 0;

      for (const ing of activeRecipeForCart.ingredients) {
        // Porównanie nazwy składnika z produktami w spiżarni (in-memory)
        const existsInPantry = pantryItems.some(
          (pantryItem) => pantryItem.name.trim().toLowerCase() === ing.name.trim().toLowerCase()
        );

        if (existsInPantry) {
          const confirmAdd = window.confirm(
            `Produkt '${ing.name}' znajduje się już w Twojej spiżarni. Czy na pewno chcesz dodać go do listy zakupów?`
          );
          if (!confirmAdd) {
            // Pomiń ten produkt
            continue;
          }
        }

        const docRef = doc(targetColRef);
        const data = {
          name: ing.name.trim(),
          quantity: ing.quantity,
          unit: ing.unit,
          checked: false,
          createdAt: serverTimestamp(),
          ...(targetList === 'family' ? { addedBy: userProfile.displayName || 'Członek rodziny' } : {})
        };

        batch.set(docRef, data);
        copiedCount++;
      }

      if (copiedCount > 0) {
        await batch.commit();
        setSuccessMsg(
          `Składniki z przepisu "${activeRecipeForCart.name}" zostały dodane do Twojej listy ${
            targetList === 'private' ? 'prywatnej' : 'rodzinnej'
          } (dodano ${copiedCount} z ${activeRecipeForCart.ingredients.length} składników)!`
        );
      } else {
        setSuccessMsg('Wszystkie składniki z przepisu znajdowały się już w spiżarni i zostały pominięte.');
      }
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Error copying ingredients:', err);
      alert('Wystąpił błąd podczas dodawania do listy zakupów.');
    } finally {
      setIsCopying(false);
      setActiveRecipeForCart(null);
    }
  };

  const displayError = profileError || firestoreError;

  // Składnik liczy się jako „masz”, tylko jeśli w spiżarni jest go więcej niż zero
  const pantryNames = new Set(pantryItems.filter((p) => p.quantity > 0).map((p) => p.name.trim().toLowerCase()));
  const hasInPantry = (ingName: string) => pantryNames.has(ingName.trim().toLowerCase());

  // Zamknięcie okna klawiszem Escape
  useEffect(() => {
    if (!activeRecipeForCart) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCopying) setActiveRecipeForCart(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeRecipeForCart, isCopying]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Przepisy"
        lede="Zapisz ulubione dania, a brakujące składniki dodasz do zakupów jednym kliknięciem."
      />

      {successMsg && <Notice tone="success">{successMsg}</Notice>}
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
                            {ing.quantity} {ing.unit}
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
                    onChange={(e) => setCurrentIngName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddIngredientRow();
                      }
                    }}
                    placeholder="Nazwa składnika (np. Makaron)"
                    className="field"
                  />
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
                      <option value="szt.">szt.</option>
                      <option value="l">l</option>
                      <option value="kg">kg</option>
                      <option value="g">g</option>
                      <option value="opak.">opak.</option>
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
                        onClick={() => handleDeleteRecipe(recipe.id)}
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
                              {ing.quantity} {ing.unit}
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

                    <button onClick={() => setActiveRecipeForCart(recipe)} className="btn-secondary mt-3 w-full">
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

      {/* Choose shopping list */}
      {activeRecipeForCart && (
        <div
          className="fixed inset-0 z-50 flex animate-fadeIn items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => !isCopying && setActiveRecipeForCart(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm animate-sheetUp rounded-t-3xl bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl sm:rounded-3xl sm:pb-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="cart-dialog-title" className="font-display text-xl font-bold">
                  Dodaj składniki do zakupów
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Gdzie dodać składniki z przepisu: <strong className="text-ink">{activeRecipeForCart.name}</strong>?
                </p>
              </div>
              <button
                onClick={() => setActiveRecipeForCart(null)}
                className="icon-btn -mr-2 -mt-1"
                aria-label="Zamknij"
                disabled={isCopying}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-[13px] text-ink-faint">
              O składniki, które już masz w spiżarni, zapytamy osobno.
            </p>

            <div className="mt-4 grid gap-2">
              <button
                onClick={() => handleMagicCopyIngredients('family')}
                disabled={isCopying}
                className="btn-primary w-full py-3"
                autoFocus
              >
                {isCopying ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Dodawanie" /> : 'Lista rodzinna'}
              </button>
              <button
                onClick={() => handleMagicCopyIngredients('private')}
                disabled={isCopying}
                className="btn-secondary w-full py-3"
              >
                Lista prywatna
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
